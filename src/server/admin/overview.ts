import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { AUDIT_PAGE_SIZE, type AuditQuery } from "@/lib/admin";

const DAY = 86_400_000;

/** Figures for the admin overview. Counts only: no amounts from anyone's ledger. */
export async function getAdminOverview(db: PrismaClient, now = new Date()) {
  const since30 = new Date(now.getTime() - 30 * DAY);
  const [byStatus, byRole, expenses, expenses30, sharedCategories, personalCategories, new30, recentUsers, recentActivity] = await Promise.all([
    db.user.groupBy({ by: ["status"], _count: { _all: true } }),
    db.user.groupBy({ by: ["role"], where: { status: "ACTIVE" }, _count: { _all: true } }),
    db.expense.count(),
    db.expense.count({ where: { createdAt: { gte: since30 } } }),
    db.category.count({ where: { isSystem: true } }),
    db.category.count({ where: { isSystem: false } }),
    db.user.count({ where: { createdAt: { gte: since30 } } }),
    db.user.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 6,
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true },
    }),
    db.auditLog.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 6,
      select: { id: true, action: true, actorEmail: true, targetType: true, targetId: true, targetLabel: true, createdAt: true },
    }),
  ]);
  const status = (s: "ACTIVE" | "BANNED") => byStatus.find((x) => x.status === s)?._count._all ?? 0;
  const active = status("ACTIVE");
  const banned = status("BANNED");
  return {
    users: { total: active + banned, active, banned, admins: byRole.find((r) => r.role === "ADMIN")?._count._all ?? 0, new30 },
    expenses: { total: expenses, last30: expenses30 },
    categories: { shared: sharedCategories, personal: personalCategories },
    recentUsers,
    recentActivity,
  };
}

export async function listAuditLogs(db: PrismaClient, query: AuditQuery) {
  const where: Prisma.AuditLogWhereInput = query.action ? { action: query.action } : {};
  const total = await db.auditLog.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const page = Math.min(query.page, pageCount);
  const rows = await db.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
    select: { id: true, action: true, actorId: true, actorEmail: true, targetType: true, targetId: true, targetLabel: true, metadata: true, createdAt: true },
  });
  return { rows, total, page, pageCount };
}
