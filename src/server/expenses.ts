import "server-only";
import type { PaymentMethod, Prisma, PrismaClient } from "@prisma/client";
import { addDays, parseDateOnly } from "@/lib/dates";
import { parseAmountToMinor } from "@/lib/money";
import type { ExpenseQuery } from "@/lib/expense-query";
import { expenseFormSchema } from "@/lib/validation/expense";
import { findUsableCategory } from "./categories";
import { deleteReceipt, ReceiptError, saveReceipt, type StoredReceipt } from "./receipts";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export type ExpenseMutationResult =
  | { ok: true; expenseId: string }
  | { ok: false; notFound?: boolean; fieldErrors: Record<string, string> };

const FORM_FIELDS = ["title", "amount", "categoryId", "date", "paymentMethod", "notes"] as const;

/** Read the expense fields from submitted form data as plain strings (files and unknown keys ignored). */
export function expenseInputFromForm(form: FormData) {
  const out: Record<string, string> = {};
  for (const key of FORM_FIELDS) {
    const v = form.get(key);
    out[key] = typeof v === "string" ? v : "";
  }
  return out;
}

type ValidatedExpense = {
  title: string;
  amountMinor: number;
  categoryId: string;
  date: Date;
  paymentMethod: PaymentMethod;
  notes: string | null;
};

async function validateExpense(
  db: PrismaClient,
  userId: string,
  input: unknown,
  today: Date,
): Promise<{ ok: true; data: ValidatedExpense } | { ok: false; fieldErrors: Record<string, string> }> {
  const parsed = expenseFormSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, fieldErrors };
  }
  const data = parsed.data;
  const date = parseDateOnly(data.date)!;
  if (date > today) return { ok: false, fieldErrors: { date: "The date can’t be in the future" } };
  if (!(await findUsableCategory(db, userId, data.categoryId))) {
    return { ok: false, fieldErrors: { categoryId: "Choose one of your categories" } };
  }
  return {
    ok: true,
    data: {
      title: data.title,
      amountMinor: parseAmountToMinor(data.amount)!,
      categoryId: data.categoryId,
      date,
      paymentMethod: data.paymentMethod as PaymentMethod,
      notes: data.notes || null,
    },
  };
}

async function storeReceipt(userId: string, file: File | null | undefined) {
  if (!file) return { ok: true as const, receipt: null };
  try {
    return { ok: true as const, receipt: await saveReceipt(userId, file) };
  } catch (err) {
    if (err instanceof ReceiptError) return { ok: false as const, fieldErrors: { receipt: err.message } };
    throw err;
  }
}

/**
 * Create an expense for `userId`. The owner always comes from the session,
 * never from the input, and the category must be shared or the user's own.
 */
export async function createExpense(
  db: PrismaClient,
  userId: string,
  input: unknown,
  today: Date,
  receiptFile?: File | null,
): Promise<ExpenseMutationResult> {
  const valid = await validateExpense(db, userId, input, today);
  if (!valid.ok) return valid;

  const stored = await storeReceipt(userId, receiptFile);
  if (!stored.ok) return stored;

  try {
    const expense = await db.expense.create({
      data: { userId, ...valid.data, ...(stored.receipt ?? {}) },
      select: { id: true },
    });
    return { ok: true, expenseId: expense.id };
  } catch (err) {
    await deleteReceipt(stored.receipt?.receiptPath, userId);
    throw err;
  }
}

/**
 * Update one of the user's own expenses. A new receipt replaces the old one;
 * `removeReceipt` clears it. Old files are deleted only after the record is saved.
 */
export async function updateExpense(
  db: PrismaClient,
  userId: string,
  expenseId: string,
  input: unknown,
  today: Date,
  options: { receiptFile?: File | null; removeReceipt?: boolean } = {},
): Promise<ExpenseMutationResult> {
  if (!OBJECT_ID.test(expenseId)) return { ok: false, notFound: true, fieldErrors: {} };
  const existing = await db.expense.findFirst({
    where: { id: expenseId, userId },
    select: { id: true, receiptPath: true },
  });
  if (!existing) return { ok: false, notFound: true, fieldErrors: {} };

  const valid = await validateExpense(db, userId, input, today);
  if (!valid.ok) return valid;

  const stored = await storeReceipt(userId, options.receiptFile);
  if (!stored.ok) return stored;

  const clearReceipt: Record<keyof StoredReceipt, null> = {
    receiptPath: null,
    receiptName: null,
    receiptMime: null,
    receiptSize: null,
  };
  const receiptChange = stored.receipt ?? (options.removeReceipt ? clearReceipt : {});

  try {
    const { count } = await db.expense.updateMany({
      where: { id: expenseId, userId },
      data: { ...valid.data, ...receiptChange },
    });
    if (count === 0) {
      await deleteReceipt(stored.receipt?.receiptPath, userId);
      return { ok: false, notFound: true, fieldErrors: {} };
    }
  } catch (err) {
    await deleteReceipt(stored.receipt?.receiptPath, userId);
    throw err;
  }

  if (existing.receiptPath && (stored.receipt || options.removeReceipt)) {
    await deleteReceipt(existing.receiptPath, userId);
  }
  return { ok: true, expenseId };
}

/** Delete one of the user's own expenses and its receipt file. */
export async function deleteExpense(db: PrismaClient, userId: string, expenseId: string) {
  if (!OBJECT_ID.test(expenseId)) return { ok: false as const };
  const existing = await db.expense.findFirst({
    where: { id: expenseId, userId },
    select: { id: true, receiptPath: true, title: true },
  });
  if (!existing) return { ok: false as const };
  const { count } = await db.expense.deleteMany({ where: { id: expenseId, userId } });
  if (count === 0) return { ok: false as const };
  await deleteReceipt(existing.receiptPath, userId);
  return { ok: true as const, title: existing.title };
}

/** One of the user's own expenses, or null. Never returns another user's record. */
export async function getExpenseForUser(db: PrismaClient, userId: string, expenseId: string) {
  if (!OBJECT_ID.test(expenseId)) return null;
  return db.expense.findFirst({ where: { id: expenseId, userId } });
}

function orderFor(sort: ExpenseQuery["sort"]): Prisma.ExpenseOrderByWithRelationInput[] {
  switch (sort) {
    case "oldest":
      return [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }];
    case "highest":
      return [{ amountMinor: "desc" }, { date: "desc" }, { id: "desc" }];
    case "lowest":
      return [{ amountMinor: "asc" }, { date: "desc" }, { id: "desc" }];
    case "title":
      return [{ title: "asc" }, { date: "desc" }, { id: "desc" }];
    default:
      return [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }];
  }
}

export function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The Prisma filter for a list query, always scoped to the user. */
export function expenseWhere(userId: string, query: ExpenseQuery): Prisma.ExpenseWhereInput {
  const where: Prisma.ExpenseWhereInput = { userId };
  if (query.q) {
    // Prisma's MongoDB connector turns `contains` into a $regex without escaping it,
    // so escape here: a search for ".*" must match those characters, not everything.
    const pattern = escapeRegex(query.q);
    where.OR = [
      { title: { contains: pattern, mode: "insensitive" } },
      { notes: { contains: pattern, mode: "insensitive" } },
    ];
  }
  if (query.category) where.categoryId = query.category;
  if (query.method) where.paymentMethod = query.method as PaymentMethod;

  let from = query.from ? parseDateOnly(query.from) : null;
  let to = query.to ? parseDateOnly(query.to) : null;
  if (from && to && from > to) [from, to] = [to, from];
  if (from || to) where.date = { ...(from ? { gte: from } : {}), ...(to ? { lt: addDays(to, 1) } : {}) };

  let min = query.min ? parseAmountToMinor(query.min) : null;
  let max = query.max ? parseAmountToMinor(query.max) : null;
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  if (min !== null || max !== null) {
    where.amountMinor = { ...(min !== null ? { gte: min } : {}), ...(max !== null ? { lte: max } : {}) };
  }
  return where;
}

export type ExpenseListRow = {
  id: string;
  title: string;
  amountMinor: number;
  date: string;
  paymentMethod: string;
  notes: string | null;
  category: { id: string; name: string; color: string };
  receipt: { name: string; mime: string; size: number } | null;
};

export async function listExpenses(db: PrismaClient, userId: string, query: ExpenseQuery) {
  const where = expenseWhere(userId, query);
  const [total, sum, everything] = await Promise.all([
    db.expense.count({ where }),
    db.expense.aggregate({ where, _sum: { amountMinor: true } }),
    db.expense.count({ where: { userId } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / query.size));
  const page = Math.min(query.page, pageCount);

  const records = await db.expense.findMany({
    where,
    orderBy: orderFor(query.sort),
    skip: (page - 1) * query.size,
    take: query.size,
    select: {
      id: true,
      title: true,
      amountMinor: true,
      date: true,
      paymentMethod: true,
      notes: true,
      receiptName: true,
      receiptMime: true,
      receiptSize: true,
      category: { select: { id: true, name: true, color: true } },
    },
  });

  const rows: ExpenseListRow[] = records.map((r) => ({
    id: r.id,
    title: r.title,
    amountMinor: r.amountMinor,
    date: r.date.toISOString().slice(0, 10),
    paymentMethod: r.paymentMethod,
    notes: r.notes,
    category: r.category,
    receipt: r.receiptName ? { name: r.receiptName, mime: r.receiptMime ?? "", size: r.receiptSize ?? 0 } : null,
  }));

  return {
    rows,
    total,
    totalMinor: sum._sum.amountMinor ?? 0,
    page,
    pageCount,
    size: query.size,
    hasAnyExpenses: everything > 0,
  };
}

export type ExpenseList = Awaited<ReturnType<typeof listExpenses>>;
