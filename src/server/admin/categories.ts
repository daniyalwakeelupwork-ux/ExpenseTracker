import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { categoryFormSchema } from "@/lib/validation/category";
import { activeAdmin, adminTransaction, AdminRefusal, NOT_ALLOWED, OBJECT_ID, writeAudit } from "./access";
import type { AdminResult } from "./users";

export const MAX_SHARED_CATEGORIES = 60;
const OTHER_KEY = "other";

export type SharedCategory = {
  id: string;
  name: string;
  color: string;
  expenseCount: number;
  budgetCount: number;
  /** People who have a personal category with the same name. */
  personalNameClashes: number;
  protected: boolean;
};

/** Shared categories with how widely they are used (counts only, across all accounts). */
export async function listSharedCategories(db: PrismaClient): Promise<SharedCategory[]> {
  const categories = await db.category.findMany({
    where: { isSystem: true },
    select: { id: true, name: true, nameKey: true, color: true },
  });
  const ids = categories.map((c) => c.id);
  const [expenses, budgets, clashes] = await Promise.all([
    db.expense.groupBy({ by: ["categoryId"], where: { categoryId: { in: ids } }, _count: { _all: true } }),
    db.budget.groupBy({ by: ["categoryId"], where: { categoryId: { in: ids } }, _count: { _all: true } }),
    db.category.groupBy({ by: ["nameKey"], where: { isSystem: false, nameKey: { in: categories.map((c) => c.nameKey) } }, _count: { _all: true } }),
  ]);
  const e = new Map(expenses.map((x) => [x.categoryId, x._count._all]));
  const b = new Map(budgets.map((x) => [x.categoryId, x._count._all]));
  const k = new Map(clashes.map((x) => [x.nameKey, x._count._all]));
  return categories
    .map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      expenseCount: e.get(c.id) ?? 0,
      budgetCount: b.get(c.id) ?? 0,
      personalNameClashes: k.get(c.nameKey) ?? 0,
      protected: c.nameKey === OTHER_KEY,
    }))
    .sort((x, y) => (x.protected ? 1 : y.protected ? -1 : x.name.localeCompare(y.name)));
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

const TAKEN = "There’s already a shared category with this name";

async function run(db: PrismaClient, fn: Parameters<typeof adminTransaction<AdminResult>>[1]): Promise<AdminResult> {
  try {
    return await adminTransaction(db, fn);
  } catch (err) {
    if (err instanceof AdminRefusal) return { ok: false, error: err.message };
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, error: TAKEN, fieldErrors: { name: TAKEN } };
    throw err;
  }
}

const clashNote = (n: number, name: string) =>
  n > 0 ? ` ${n} ${n === 1 ? "person has" : "people have"} a personal category also called “${name}” and will see both.` : "";

export async function createSharedCategory(db: PrismaClient, actorId: string, input: unknown): Promise<AdminResult> {
  const parsed = categoryFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error.issues) };
  const { name, color } = parsed.data;
  const nameKey = name.toLowerCase();

  return run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    if ((await tx.category.count({ where: { isSystem: true } })) >= MAX_SHARED_CATEGORIES) {
      throw new AdminRefusal(`There can be up to ${MAX_SHARED_CATEGORIES} shared categories.`);
    }
    if (await tx.category.findFirst({ where: { isSystem: true, nameKey }, select: { id: true } })) {
      return { ok: false, error: TAKEN, fieldErrors: { name: TAKEN } };
    }
    const created = await tx.category.create({ data: { name, nameKey, color, isSystem: true, userId: null }, select: { id: true } });
    await writeAudit(tx, actor, "CATEGORY_CREATED", { type: "Category", id: created.id, label: name }, { name, color });
    const clashes = await tx.category.count({ where: { isSystem: false, nameKey } });
    return { ok: true, message: `“${name}” is now available to everyone.${clashNote(clashes, name)}` };
  });
}

export async function updateSharedCategory(db: PrismaClient, actorId: string, categoryId: string, input: unknown): Promise<AdminResult> {
  if (!OBJECT_ID.test(categoryId)) return { ok: false, error: "This category no longer exists." };
  const parsed = categoryFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fieldErrors(parsed.error.issues) };
  const { name, color } = parsed.data;
  const nameKey = name.toLowerCase();

  return run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    const existing = await tx.category.findFirst({ where: { id: categoryId, isSystem: true }, select: { id: true, name: true, nameKey: true, color: true } });
    if (!existing) throw new AdminRefusal("This category no longer exists.");
    if (existing.nameKey === OTHER_KEY && nameKey !== OTHER_KEY) {
      const msg = "“Other” can’t be renamed: expenses from deleted categories move into it. You can change its colour.";
      return { ok: false, error: msg, fieldErrors: { name: msg } };
    }
    if (existing.name === name && existing.color === color) return { ok: true, message: "No changes to save." };
    if (nameKey !== existing.nameKey && (await tx.category.findFirst({ where: { isSystem: true, nameKey }, select: { id: true } }))) {
      return { ok: false, error: TAKEN, fieldErrors: { name: TAKEN } };
    }
    await tx.category.update({ where: { id: existing.id }, data: { name, nameKey, color } });
    await writeAudit(tx, actor, "CATEGORY_UPDATED", { type: "Category", id: existing.id, label: name }, {
      before: { name: existing.name, color: existing.color },
      after: { name, color },
    });
    return { ok: true, message: `“${name}” is updated for everyone.` };
  });
}

/**
 * Delete a shared category, but only when it is safe: no expense or budget in
 * any account uses it, so nobody's records change. "Other" can't be deleted.
 */
export async function deleteSharedCategory(db: PrismaClient, actorId: string, categoryId: string): Promise<AdminResult> {
  if (!OBJECT_ID.test(categoryId)) return { ok: false, error: "This category no longer exists." };
  return run(db, async (tx) => {
    const actor = await activeAdmin(tx, actorId);
    if (!actor) throw new AdminRefusal(NOT_ALLOWED);
    const existing = await tx.category.findFirst({ where: { id: categoryId, isSystem: true }, select: { id: true, name: true, nameKey: true, color: true } });
    if (!existing) throw new AdminRefusal("This category no longer exists.");
    if (existing.nameKey === OTHER_KEY) throw new AdminRefusal("“Other” can’t be deleted: expenses from deleted categories move into it.");
    const [expenses, budgets] = await Promise.all([
      tx.expense.count({ where: { categoryId: existing.id } }),
      tx.budget.count({ where: { categoryId: existing.id } }),
    ]);
    if (expenses > 0 || budgets > 0) {
      const parts = [
        expenses > 0 ? `${expenses.toLocaleString("en-US")} ${expenses === 1 ? "expense" : "expenses"}` : null,
        budgets > 0 ? `${budgets} ${budgets === 1 ? "budget" : "budgets"}` : null,
      ].filter(Boolean);
      throw new AdminRefusal(`“${existing.name}” is used by ${parts.join(" and ")} across all accounts, so it can’t be deleted. You can rename it instead.`);
    }
    await tx.category.delete({ where: { id: existing.id } });
    await writeAudit(tx, actor, "CATEGORY_DELETED", { type: "Category", id: existing.id, label: existing.name }, {
      name: existing.name,
      color: existing.color,
    });
    return { ok: true, message: `“${existing.name}” was deleted.` };
  });
}
