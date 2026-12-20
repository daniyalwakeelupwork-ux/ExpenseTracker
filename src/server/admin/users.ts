import "server-only";
import type { Prisma, PrismaClient, Role } from "@prisma/client";
import { ADMIN_PAGE_SIZE, banSchema, ROLE_LABELS, roleSchema, type UserQuery } from "@/lib/admin";
import { escapeRegex } from "@/server/expenses";
import { notifySystem } from "@/server/notifications";
import { activeAdmin, adminTransaction, AdminRefusal, assertNotLastAdmin, NOT_ALLOWED, OBJECT_ID, writeAudit } from "./access";

/** Fields an administrator may see. Never the password hash or lockout internals. */
const publicUser = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  bannedAt: true,
  bannedReason: true,
  lastLoginAt: true,
  createdAt: true,
  currency: true,
} satisfies Prisma.UserSelect;

export type AdminUserRow = Prisma.UserGetPayload<{ select: typeof publicUser }> & { expenseCount: number };

export async function listUsers(db: PrismaClient, query: UserQuery) {
  const where: Prisma.UserWhereInput = {};
  if (query.q) {
    const pattern = escapeRegex(query.q);
    where.OR = [{ name: { contains: pattern, mode: "insensitive" } }, { email: { contains: pattern, mode: "insensitive" } }];
  }
  if (query.role) where.role = query.role;
  if (query.status) where.status = query.status;

  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    query.sort === "oldest"
      ? [{ createdAt: "asc" }, { id: "asc" }]
      : query.sort === "name"
        ? [{ name: "asc" }, { id: "asc" }]
        : query.sort === "last_login"
          ? [{ lastLoginAt: "desc" }, { id: "desc" }]
          : [{ createdAt: "desc" }, { id: "desc" }];

  const total = await db.user.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const page = Math.min(query.page, pageCount);
  const users = await db.user.findMany({
    where,
    orderBy,
    skip: (page - 1) * ADMIN_PAGE_SIZE,
    take: ADMIN_PAGE_SIZE,
    select: publicUser,
  });
  const counts = users.length
    ? await db.expense.groupBy({ by: ["userId"], where: { userId: { in: users.map((u) => u.id) } }, _count: { _all: true } })
    : [];
  const byUser = new Map(counts.map((c) => [c.userId, c._count._all]));
  const rows: AdminUserRow[] = users.map((u) => ({ ...u, expenseCount: byUser.get(u.id) ?? 0 }));
  return { rows, total, page, pageCount };
}

/**
 * One account for the admin detail page: profile, status and counts of what
 * it has recorded. Amounts and the records themselves stay private to the
 * account holder.
 */
export async function getUserDetail(db: PrismaClient, userId: string) {
  if (!OBJECT_ID.test(userId)) return null;
  const user = await db.user.findUnique({ where: { id: userId }, select: publicUser });
  if (!user) return null;
  const [expenses, budgets, categories, history, activeAdmins] = await Promise.all([
    db.expense.count({ where: { userId } }),
    db.budget.count({ where: { userId } }),
    db.category.count({ where: { userId } }),
    db.auditLog.findMany({
      where: { targetType: "User", targetId: userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      select: { id: true, action: true, actorEmail: true, metadata: true, createdAt: true },
    }),
    db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } }),
  ]);
  return { user, counts: { expenses, budgets, categories }, history, activeAdmins };
}

export type AdminResult = { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

async function run(db: PrismaClient, fn: Parameters<typeof adminTransaction<AdminResult>>[1]): Promise<AdminResult> {
  try {
    return await adminTransaction(db, fn);
  } catch (err) {
    if (err instanceof AdminRefusal) return { ok: false, error: err.message };
    throw err;
  }
}

/** Ban an account: it can't sign in, and every session it has ends at once. */
export async function banUser(db: PrismaClient, actorId: string, targetId: string, input: unknown): Promise<AdminResult> {
  const parsed = banSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the reason.", fieldErrors: { reason: parsed.error.issues[0]?.message ?? "Invalid reason" } };
  if (!OBJECT_ID.test(targetId)) return { ok: false, error: "This account no longer exists." };
  if (actorId === targetId) return { ok: false, error: "You can’t ban your own account." };
  const reason = parsed.data.reason;

  return run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, role: true, status: true } });
    if (!target) throw new AdminRefusal("This account no longer exists.");
    if (target.status === "BANNED") throw new AdminRefusal("This account is already banned.");
    if (target.role === "ADMIN") await assertNotLastAdmin(tx, target.id);

    await tx.user.update({
      where: { id: target.id },
      data: { status: "BANNED", bannedAt: new Date(), bannedReason: reason || null, sessionVersion: { increment: 1 } },
    });
    await writeAudit(tx, actor, "USER_BANNED", { type: "User", id: target.id, label: target.email }, {
      reason: reason || null,
      previousRole: target.role,
    });
    return { ok: true, message: `${target.email} is banned and has been signed out.` };
  });
}

export async function unbanUser(db: PrismaClient, actorId: string, targetId: string): Promise<AdminResult> {
  if (!OBJECT_ID.test(targetId)) return { ok: false, error: "This account no longer exists." };
  return run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, status: true, bannedReason: true } });
    if (!target) throw new AdminRefusal("This account no longer exists.");
    if (target.status !== "BANNED") throw new AdminRefusal("This account isn’t banned.");

    await tx.user.update({
      where: { id: target.id },
      // A fresh start: clear the ban and any sign-in lockout built up before it.
      data: { status: "ACTIVE", bannedAt: null, bannedReason: null, failedLoginAttempts: 0, lockedUntil: null },
    });
    await writeAudit(tx, actor, "USER_UNBANNED", { type: "User", id: target.id, label: target.email }, {
      previousReason: target.bannedReason ?? null,
    });
    return { ok: true, message: `${target.email} can sign in again.` };
  });
}

/**
 * Change an account's role. The change applies on the account's next request,
 * because the role is always read from the database, never from the session.
 */
export async function changeRole(db: PrismaClient, actorId: string, targetId: string, input: unknown): Promise<AdminResult> {
  const parsed = roleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a role." };
  if (!OBJECT_ID.test(targetId)) return { ok: false, error: "This account no longer exists." };
  if (actorId === targetId) return { ok: false, error: "You can’t change your own role. Ask another administrator." };
  const role: Role = parsed.data.role;

  const result = await run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    const target = await tx.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, role: true, status: true } });
    if (!target) throw new AdminRefusal("This account no longer exists.");
    if (target.role === role) throw new AdminRefusal(`This account is already ${role === "ADMIN" ? "an administrator" : "a consumer"}.`);
    if (target.role === "ADMIN" && target.status === "ACTIVE") await assertNotLastAdmin(tx, target.id);

    await tx.user.update({ where: { id: target.id }, data: { role } });
    await writeAudit(tx, actor, "ROLE_CHANGED", { type: "User", id: target.id, label: target.email }, { from: target.role, to: role });
    return { ok: true, message: `${target.email} is now ${role === "ADMIN" ? "an administrator" : "a consumer"}.` };
  });

  if (result.ok) {
    // Let the person know inside EXPENSE TRACKER. A notice failing never undoes the change.
    await notifySystem(
      db,
      targetId,
      `role:${Date.now()}`,
      role === "ADMIN" ? "You’re now an administrator" : "Your administrator access was removed",
      role === "ADMIN"
        ? "An administrator gave your account access to the admin area. Open it from your account menu."
        : `Your account is now a ${ROLE_LABELS.CONSUMER.toLowerCase()} account. Your own expenses, budgets and reports are unchanged.`,
    ).catch(() => false);
  }
  return result;
}
