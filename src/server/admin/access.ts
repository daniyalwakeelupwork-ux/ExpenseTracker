import "server-only";
import { Prisma, type AuditAction, type PrismaClient } from "@prisma/client";

export type Tx = Prisma.TransactionClient;
export type AdminActor = { id: string; email: string };

export const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Thrown inside a transaction to abort it with a message for the admin. */
export class AdminRefusal extends Error {}

/**
 * The acting user, but only while they are an active administrator. Every
 * admin operation calls this again inside its transaction, so a request from
 * someone who was demoted or banned a moment ago is refused.
 */
export async function activeAdmin(db: PrismaClient | Tx, actorId: string): Promise<AdminActor | null> {
  if (!OBJECT_ID.test(actorId)) return null;
  const actor = await db.user.findUnique({ where: { id: actorId }, select: { id: true, email: true, role: true, status: true } });
  return actor && actor.role === "ADMIN" && actor.status === "ACTIVE" ? { id: actor.id, email: actor.email } : null;
}

export const NOT_ALLOWED = "You need to be an active administrator to do that.";

export async function writeAudit(
  db: PrismaClient | Tx,
  actor: AdminActor,
  action: AuditAction,
  target: { type: "User" | "Category"; id: string | null; label: string | null },
  metadata?: Prisma.InputJsonObject,
) {
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action,
      targetType: target.type,
      targetId: target.id,
      targetLabel: target.label,
      ...(metadata ? { metadata } : {}),
    },
  });
}

/**
 * Run an admin transaction, retrying when MongoDB reports a write conflict
 * with a concurrent transaction (the loser re-runs and sees the new state).
 */
export async function adminTransaction<T>(db: PrismaClient, fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(fn, { maxWait: 10_000, timeout: 15_000 });
    } catch (err) {
      const conflict =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === "P2034" || /write ?conflict/i.test(err.message));
      if (!conflict || attempt >= 6) throw err;
      await new Promise((r) => setTimeout(r, 20 * attempt + Math.random() * 40));
    }
  }
}

/**
 * Guard for any change that takes away an active administrator (a ban or a
 * demotion). Counts the other active administrators and touches every one of
 * them, so two such changes running at the same moment conflict and are
 * serialised: the second one re-runs, sees the first, and is refused if it
 * would leave nobody to administer EXPENSE TRACKER.
 */
export async function assertNotLastAdmin(tx: Tx, targetId: string) {
  const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
  await tx.user.updateMany({ where: { id: { in: admins.map((a) => a.id) } }, data: { updatedAt: new Date() } });
  if (!admins.some((a) => a.id !== targetId)) {
    throw new AdminRefusal("This is the last active administrator. Make someone else an administrator first.");
  }
}
