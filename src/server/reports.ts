import "server-only";
import type { PaymentMethod, Prisma, PrismaClient } from "@prisma/client";
import { addDays, addMonths, parseDateOnly, startOfMonth } from "@/lib/dates";
import { paymentMethodLabel, PAYMENT_METHODS } from "@/lib/expense-options";
import type { ReportFilters } from "@/lib/report-query";
import { findUsableCategory } from "./categories";

/** Largest export, to keep files and server memory reasonable. */
export const MAX_EXPORT_ROWS = 10_000;

export type ReportExpense = {
  id: string;
  title: string;
  amountMinor: number;
  date: string;
  paymentMethod: string;
  notes: string | null;
  category: { name: string; color: string };
};

function rangeOf(filters: ReportFilters) {
  const start = parseDateOnly(filters.from)!;
  const last = parseDateOnly(filters.to)!;
  return { start, last, end: addDays(last, 1) };
}

/** The filter for a report, always scoped to the signed-in user's own expenses. */
async function reportWhere(db: PrismaClient, userId: string, filters: ReportFilters) {
  const { start, end } = rangeOf(filters);
  const where: Prisma.ExpenseWhereInput = { userId, date: { gte: start, lt: end } };
  // Only shared categories or the user's own can be selected; anything else is ignored.
  const category = filters.category ? await findUsableCategory(db, userId, filters.category) : null;
  if (category) where.categoryId = category.id;
  if (filters.method) where.paymentMethod = filters.method as PaymentMethod;
  return { where, categoryId: category?.id ?? null };
}

function monthKeys(start: Date, last: Date) {
  const keys: string[] = [];
  for (let m = startOfMonth(start); m <= last; m = addMonths(m, 1)) keys.push(m.toISOString().slice(0, 7));
  return keys;
}

const toNumber = (v: number | { $numberLong: string } | undefined) =>
  v === undefined ? 0 : typeof v === "number" ? v : Number(v.$numberLong);

const selectExpense = {
  id: true,
  title: true,
  amountMinor: true,
  date: true,
  paymentMethod: true,
  notes: true,
  category: { select: { name: true, color: true } },
} as const;

type ExpenseRecord = {
  id: string;
  title: string;
  amountMinor: number;
  date: Date;
  paymentMethod: string;
  notes: string | null;
  category: { name: string; color: string };
};

const toRow = (e: ExpenseRecord): ReportExpense => ({ ...e, date: e.date.toISOString().slice(0, 10) });

export async function getReport(
  db: PrismaClient,
  userId: string,
  filters: ReportFilters,
  options: { transactions?: number } = {},
) {
  const { start, last, end } = rangeOf(filters);
  const { where, categoryId } = await reportWhere(db, userId, filters);

  const match: Prisma.InputJsonObject = {
    userId: { $oid: userId },
    date: { $gte: { $date: start.toISOString() }, $lt: { $date: end.toISOString() } },
  };
  const fullMatch: Prisma.InputJsonObject = {
    ...match,
    ...(categoryId ? { categoryId: { $oid: categoryId } } : {}),
    ...(filters.method ? { paymentMethod: filters.method } : {}),
  };

  const [totals, byCategoryRaw, byMethodRaw, monthlyRaw, highest, lowest, transactions] = await Promise.all([
    db.expense.aggregate({ where, _sum: { amountMinor: true }, _count: { _all: true } }),
    db.expense.groupBy({ by: ["categoryId"], where, _sum: { amountMinor: true }, _count: { _all: true } }),
    db.expense.groupBy({ by: ["paymentMethod"], where, _sum: { amountMinor: true }, _count: { _all: true } }),
    db.expense.aggregateRaw({
      pipeline: [
        { $match: fullMatch },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$date", timezone: "UTC" } },
            total: { $sum: "$amountMinor" },
            count: { $sum: 1 },
          },
        },
      ],
    }) as unknown as Promise<Array<{ _id: string; total: number | { $numberLong: string }; count: number }>>,
    db.expense.findFirst({ where, orderBy: [{ amountMinor: "desc" }, { date: "desc" }, { id: "desc" }], select: selectExpense }),
    db.expense.findFirst({ where, orderBy: [{ amountMinor: "asc" }, { date: "asc" }, { id: "asc" }], select: selectExpense }),
    db.expense.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take: options.transactions ?? 100,
      select: selectExpense,
    }),
  ]);

  const totalMinor = totals._sum.amountMinor ?? 0;
  const count = totals._count._all;
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);

  // Names only for categories that appear, limited to what this user may see.
  const categories = byCategoryRaw.length
    ? await db.category.findMany({
        where: { id: { in: byCategoryRaw.map((c) => c.categoryId) }, OR: [{ isSystem: true }, { userId }] },
        select: { id: true, name: true, color: true },
      })
    : [];
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const byCategory = byCategoryRaw
    .map((c) => ({
      id: c.categoryId,
      name: categoryById.get(c.categoryId)?.name ?? "Uncategorised",
      color: categoryById.get(c.categoryId)?.color ?? "#57534e",
      totalMinor: c._sum.amountMinor ?? 0,
      count: c._count._all,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor || a.name.localeCompare(b.name));

  const methodOrder = new Map(PAYMENT_METHODS.map((m, i) => [m.value as string, i]));
  const byMethod = byMethodRaw
    .map((m) => ({
      method: m.paymentMethod,
      label: paymentMethodLabel(m.paymentMethod),
      totalMinor: m._sum.amountMinor ?? 0,
      count: m._count._all,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor || (methodOrder.get(a.method) ?? 0) - (methodOrder.get(b.method) ?? 0));

  const monthlyMap = new Map(monthlyRaw.map((r) => [r._id, { total: toNumber(r.total), count: r.count }]));
  const monthly = monthKeys(start, last).map((month) => ({
    month,
    totalMinor: monthlyMap.get(month)?.total ?? 0,
    count: monthlyMap.get(month)?.count ?? 0,
  }));

  return {
    filters,
    categoryName: categoryId ? (categoryById.get(categoryId)?.name ?? (await db.category.findUnique({ where: { id: categoryId }, select: { name: true } }))?.name ?? null) : null,
    summary: {
      totalMinor,
      count,
      averageMinor: count > 0 ? Math.round(totalMinor / count) : 0,
      days,
      perDayMinor: days > 0 ? Math.round(totalMinor / days) : 0,
    },
    highest: highest ? toRow(highest) : null,
    lowest: lowest ? toRow(lowest) : null,
    byCategory,
    byMethod,
    monthly,
    transactions: transactions.map(toRow),
  };
}

export type Report = Awaited<ReturnType<typeof getReport>>;
