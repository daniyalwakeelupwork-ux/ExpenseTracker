import "server-only";
import type { PrismaClient } from "@prisma/client";
import {
  addMonths,
  monthRange,
  periodToDateComparison,
  recentMonthKeys,
  startOfMonth,
  weekRange,
  type DateRange,
} from "@/lib/dates";
import { percentChange } from "@/lib/money";
import { paymentMethodLabel } from "@/lib/expense-options";
import { activeBudgetProgress } from "./budgets";

export const TREND_MONTHS = 6;

async function sumInRange(db: PrismaClient, userId: string, range: DateRange) {
  const agg = await db.expense.aggregate({
    where: { userId, date: { gte: range.start, lt: range.end } },
    _sum: { amountMinor: true },
    _count: { _all: true },
  });
  return { total: agg._sum.amountMinor ?? 0, count: agg._count._all };
}

/** Monthly totals for the last `TREND_MONTHS` calendar months, zero-filled. */
async function monthlyTrend(db: PrismaClient, userId: string, today: Date) {
  const keys = recentMonthKeys(today, TREND_MONTHS);
  const start = addMonths(startOfMonth(today), -(TREND_MONTHS - 1));
  const end = monthRange(today).end;
  const rows = (await db.expense.aggregateRaw({
    pipeline: [
      {
        $match: {
          userId: { $oid: userId },
          date: { $gte: { $date: start.toISOString() }, $lt: { $date: end.toISOString() } },
        },
      },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$date", timezone: "UTC" } }, total: { $sum: "$amountMinor" } } },
    ],
  })) as unknown as Array<{ _id: string; total: number | { $numberLong: string } }>;
  const totals = new Map(
    rows.map((r) => [r._id, typeof r.total === "number" ? r.total : Number(r.total.$numberLong)]),
  );
  return keys.map((key) => ({ month: key, totalMinor: totals.get(key) ?? 0 }));
}

export async function getDashboardData(db: PrismaClient, userId: string, today: Date) {
  const month = monthRange(today);
  const week = weekRange(today);
  const monthCompare = periodToDateComparison(today, "month");
  const weekCompare = periodToDateComparison(today, "week");

  const [
    monthTotals,
    weekTotals,
    monthToDate,
    prevMonthToDate,
    weekToDate,
    prevWeekToDate,
    trend,
    byCategoryRaw,
    byMethodRaw,
    recent,
    budgets,
    notifications,
    unreadCount,
    totalExpenseCount,
    customCategoryCount,
  ] = await Promise.all([
    sumInRange(db, userId, month),
    sumInRange(db, userId, week),
    sumInRange(db, userId, monthCompare.current),
    sumInRange(db, userId, monthCompare.previous),
    sumInRange(db, userId, weekCompare.current),
    sumInRange(db, userId, weekCompare.previous),
    monthlyTrend(db, userId, today),
    db.expense.groupBy({
      by: ["categoryId"],
      where: { userId, date: { gte: month.start, lt: month.end } },
      _sum: { amountMinor: true },
    }),
    db.expense.groupBy({
      by: ["paymentMethod"],
      where: { userId, date: { gte: month.start, lt: month.end } },
      _sum: { amountMinor: true },
      _count: { _all: true },
    }),
    db.expense.findMany({
      where: { userId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: {
        id: true,
        title: true,
        amountMinor: true,
        date: true,
        paymentMethod: true,
        category: { select: { name: true, color: true } },
      },
    }),
    activeBudgetProgress(db, userId, today),
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, type: true, title: true, message: true, createdAt: true, readAt: true, budgetId: true },
    }),
    db.notification.count({ where: { userId, OR: [{ readAt: { isSet: false } }, { readAt: null }] } }),
    db.expense.count({ where: { userId } }),
    db.category.count({ where: { userId } }),
  ]);

  // Category names only for categories that actually appear this month, scoped to what the user may see.
  const categoryIds = byCategoryRaw.map((r) => r.categoryId);
  const categories = categoryIds.length
    ? await db.category.findMany({
        where: { id: { in: categoryIds }, OR: [{ isSystem: true }, { userId }] },
        select: { id: true, name: true, color: true },
      })
    : [];
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const byCategory = byCategoryRaw
    .map((r) => ({
      categoryId: r.categoryId,
      name: categoryById.get(r.categoryId)?.name ?? "Uncategorised",
      color: categoryById.get(r.categoryId)?.color ?? "#57534e",
      totalMinor: r._sum.amountMinor ?? 0,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor);

  const byPaymentMethod = byMethodRaw
    .map((r) => ({
      method: r.paymentMethod,
      label: paymentMethodLabel(r.paymentMethod),
      totalMinor: r._sum.amountMinor ?? 0,
      count: r._count._all,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor);

  // "Remaining budget" refers to the user's overall monthly budget, if they have one.
  const monthlyOverall = budgets.find((b) => b.scope === "OVERALL" && b.period === "MONTHLY") ?? null;

  return {
    today,
    month,
    week,
    summary: {
      monthTotalMinor: monthTotals.total,
      monthCount: monthTotals.count,
      weekTotalMinor: weekTotals.total,
      weekCount: weekTotals.count,
      monthChangePct: percentChange(monthToDate.total, prevMonthToDate.total),
      monthPrevToDateMinor: prevMonthToDate.total,
      weekChangePct: percentChange(weekToDate.total, prevWeekToDate.total),
      weekPrevToDateMinor: prevWeekToDate.total,
      monthlyBudget: monthlyOverall,
    },
    trend,
    byCategory,
    byPaymentMethod,
    recent,
    budgets,
    warnings: budgets.filter((b) => b.state !== "on_track").sort((a, b) => b.percent - a.percent),
    notifications,
    unreadCount,
    onboarding: {
      hasExpenses: totalExpenseCount > 0,
      hasCustomCategories: customCategoryCount > 0,
      hasBudgets: budgets.length > 0,
    },
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
