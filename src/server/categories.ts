import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { DEFAULT_CATEGORIES } from "@/lib/expense-options";
import { categoryFormSchema, MAX_CATEGORIES_PER_USER } from "@/lib/validation/category";

/**
 * Make sure the shared default categories exist. Idempotent and safe to run
 * concurrently: the unique (userId, nameKey) index rejects duplicates.
 */
export async function ensureDefaultCategories(db: PrismaClient) {
  const existing = await db.category.findMany({ where: { isSystem: true }, select: { nameKey: true } });
  const have = new Set(existing.map((c) => c.nameKey));
  for (const c of DEFAULT_CATEGORIES) {
    const nameKey = c.name.toLowerCase();
    if (have.has(nameKey)) continue;
    try {
      await db.category.create({ data: { name: c.name, nameKey, color: c.color, isSystem: true, userId: null } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    }
  }
}

/**
 * Make sure the shared "Other" category exists: expenses from deleted
 * categories move into it. Unlike ensureDefaultCategories this never brings
 * back shared categories an administrator deleted on purpose.
 */
export async function ensureOtherCategory(db: PrismaClient) {
  const existing = await db.category.findFirst({ where: { isSystem: true, nameKey: "other" }, select: { id: true } });
  if (existing) return existing;
  const other = DEFAULT_CATEGORIES.find((c) => c.name === "Other");
  try {
    return await db.category.create({
      data: { name: "Other", nameKey: "other", color: other?.color ?? "#57534e", isSystem: true, userId: null },
      select: { id: true },
    });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
    return db.category.findFirst({ where: { isSystem: true, nameKey: "other" }, select: { id: true } });
  }
}

export type CategoryOption = { id: string; name: string; color: string; isSystem: boolean };

/** Shared categories plus the user's own, alphabetically, with "Other" last. */
export async function listCategoriesForUser(db: PrismaClient, userId: string): Promise<CategoryOption[]> {
  let categories = await db.category.findMany({
    where: { OR: [{ isSystem: true }, { userId }] },
    select: { id: true, name: true, color: true, isSystem: true },
  });
  if (!categories.some((c) => c.isSystem)) {
    await ensureDefaultCategories(db);
    categories = await db.category.findMany({
      where: { OR: [{ isSystem: true }, { userId }] },
      select: { id: true, name: true, color: true, isSystem: true },
    });
  }
  return categories.sort((a, b) => {
    if (a.name === "Other") return 1;
    if (b.name === "Other") return -1;
    return a.name.localeCompare(b.name);
  });
}

/** A category the user may file an expense under: shared, or their own. */
export async function findUsableCategory(db: PrismaClient, userId: string, categoryId: string) {
  return db.category.findFirst({
    where: { id: categoryId, OR: [{ isSystem: true }, { userId }] },
    select: { id: true },
  });
}

export type CategoryMutationResult =
  | { ok: true; categoryId: string }
  | { ok: false; notFound?: boolean; error?: string; fieldErrors: Record<string, string> };

function fieldErrorsFrom(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const issue of issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

/** A clash with a shared category or another of the user's own, case-insensitively. */
async function nameTaken(db: PrismaClient, userId: string, nameKey: string, exceptId?: string) {
  const clash = await db.category.findFirst({
    where: {
      nameKey,
      OR: [{ isSystem: true }, { userId }],
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { isSystem: true },
  });
  if (!clash) return null;
  return clash.isSystem ? "There’s already a shared category with this name" : "You already have a category with this name";
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export async function createCategory(db: PrismaClient, userId: string, input: unknown): Promise<CategoryMutationResult> {
  const parsed = categoryFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { name, color } = parsed.data;
  const nameKey = name.toLowerCase();

  const owned = await db.category.count({ where: { userId } });
  if (owned >= MAX_CATEGORIES_PER_USER) {
    return { ok: false, error: `You can have up to ${MAX_CATEGORIES_PER_USER} categories of your own.`, fieldErrors: {} };
  }
  const taken = await nameTaken(db, userId, nameKey);
  if (taken) return { ok: false, fieldErrors: { name: taken } };

  try {
    const created = await db.category.create({
      data: { name, nameKey, color, userId, isSystem: false },
      select: { id: true },
    });
    return { ok: true, categoryId: created.id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, fieldErrors: { name: "You already have a category with this name" } };
    }
    throw err;
  }
}

/** Rename or recolour one of the user's own categories. Shared categories can't be changed here. */
export async function updateCategory(
  db: PrismaClient,
  userId: string,
  categoryId: string,
  input: unknown,
): Promise<CategoryMutationResult> {
  if (!OBJECT_ID.test(categoryId)) return { ok: false, notFound: true, fieldErrors: {} };
  const existing = await db.category.findFirst({ where: { id: categoryId, userId, isSystem: false }, select: { id: true } });
  if (!existing) return { ok: false, notFound: true, fieldErrors: {} };

  const parsed = categoryFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { name, color } = parsed.data;
  const nameKey = name.toLowerCase();
  const taken = await nameTaken(db, userId, nameKey, categoryId);
  if (taken) return { ok: false, fieldErrors: { name: taken } };

  try {
    const { count } = await db.category.updateMany({
      where: { id: categoryId, userId, isSystem: false },
      data: { name, nameKey, color },
    });
    if (count === 0) return { ok: false, notFound: true, fieldErrors: {} };
    return { ok: true, categoryId };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, fieldErrors: { name: "You already have a category with this name" } };
    }
    throw err;
  }
}

export type DeleteCategoryResult =
  | { ok: true; movedExpenses: number }
  | { ok: false; notFound?: boolean; error?: string };

/**
 * Delete one of the user's own categories. Its expenses move to the shared
 * "Other" category in the same transaction, so nothing is lost or orphaned.
 * Refused while a budget still tracks the category.
 */
export async function deleteCategory(db: PrismaClient, userId: string, categoryId: string): Promise<DeleteCategoryResult> {
  if (!OBJECT_ID.test(categoryId)) return { ok: false, notFound: true };
  const existing = await db.category.findFirst({ where: { id: categoryId, userId, isSystem: false }, select: { id: true } });
  if (!existing) return { ok: false, notFound: true };

  const budgets = await db.budget.count({ where: { categoryId } });
  if (budgets > 0) {
    return {
      ok: false,
      error: `This category is used by ${budgets} budget${budgets === 1 ? "" : "s"}. Delete those budgets or change their category first.`,
    };
  }

  const other = await ensureOtherCategory(db);
  if (!other) return { ok: false, error: "The shared “Other” category is missing. Ask an administrator to restore it." };

  return db.$transaction(async (tx) => {
    const moved = await tx.expense.updateMany({ where: { categoryId }, data: { categoryId: other.id } });
    const { count } = await tx.category.deleteMany({ where: { id: categoryId, userId, isSystem: false } });
    if (count === 0) throw new Error("Category disappeared during delete");
    return { ok: true as const, movedExpenses: moved.count };
  });
}

export type CategoryWithUsage = CategoryOption & { expenseCount: number; totalMinor: number; budgetCount: number };

/** Categories the user can see, with how much of their own spending each one holds. */
export async function listCategoriesWithUsage(db: PrismaClient, userId: string): Promise<CategoryWithUsage[]> {
  const [categories, usage, budgets] = await Promise.all([
    listCategoriesForUser(db, userId),
    db.expense.groupBy({ by: ["categoryId"], where: { userId }, _count: { _all: true }, _sum: { amountMinor: true } }),
    db.budget.groupBy({ by: ["categoryId"], where: { userId, categoryId: { not: null } }, _count: { _all: true } }),
  ]);
  const byId = new Map(usage.map((u) => [u.categoryId, u]));
  const budgetsById = new Map(budgets.map((b) => [b.categoryId, b._count._all]));
  return categories.map((c) => ({
    ...c,
    expenseCount: byId.get(c.id)?._count._all ?? 0,
    totalMinor: byId.get(c.id)?._sum.amountMinor ?? 0,
    budgetCount: budgetsById.get(c.id) ?? 0,
  }));
}
