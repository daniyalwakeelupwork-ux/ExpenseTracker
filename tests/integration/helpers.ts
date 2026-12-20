import { PrismaClient } from "@prisma/client";

export const db = new PrismaClient();

export async function resetDatabase() {
  await db.auditLog.deleteMany();
  await db.notification.deleteMany();
  await db.budget.deleteMany();
  await db.expense.deleteMany();
  await db.category.deleteMany();
  await db.account.deleteMany();
  await db.user.deleteMany();
}
