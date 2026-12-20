import { dayRange, monthRange, weekRange, type DateRange } from "./dates";

export type BudgetPeriodName = "DAILY" | "WEEKLY" | "MONTHLY";
export type BudgetState = "on_track" | "warning" | "exceeded";

export const WARNING_THRESHOLD = 80;

/**
 * Warning from 80% up to and including 100%; exceeded only above 100%.
 */
export function budgetState(spentMinor: number, limitMinor: number): BudgetState {
  if (limitMinor <= 0) return spentMinor > 0 ? "exceeded" : "on_track";
  const pct = (spentMinor / limitMinor) * 100;
  if (pct > 100) return "exceeded";
  if (pct >= WARNING_THRESHOLD) return "warning";
  return "on_track";
}

/**
 * The budget's current period, aligned to calendar days, ISO weeks (Mon-Sun)
 * or calendar months, and clipped to the budget's own start and end dates.
 * Returns null when the budget is not running on `today`.
 */
export function currentBudgetPeriod(
  period: BudgetPeriodName,
  today: Date,
  startDate: Date,
  endDate: Date | null,
): DateRange | null {
  if (today < startDate) return null;
  if (endDate && today > endDate) return null;
  const base = period === "DAILY" ? dayRange(today) : period === "WEEKLY" ? weekRange(today) : monthRange(today);
  const start = base.start < startDate ? startDate : base.start;
  // endDate is inclusive (a calendar date), so the exclusive bound is the day after.
  const endExclusive = endDate ? new Date(endDate.getTime() + 86_400_000) : null;
  const end = endExclusive && endExclusive < base.end ? endExclusive : base.end;
  return { start, end };
}

export function budgetPercent(spentMinor: number, limitMinor: number) {
  return limitMinor > 0 ? (spentMinor / limitMinor) * 100 : 0;
}

export const PERIOD_LABELS = {
  DAILY: { adjective: "Daily", noun: "day", per: "per day" },
  WEEKLY: { adjective: "Weekly", noun: "week", per: "per week" },
  MONTHLY: { adjective: "Monthly", noun: "month", per: "per month" },
} as const;

function calendarRange(period: BudgetPeriodName, date: Date): DateRange {
  return period === "DAILY" ? dayRange(date) : period === "WEEKLY" ? weekRange(date) : monthRange(date);
}

/**
 * The budget's periods, newest first, ending with the one that contains
 * `today` (or the budget's last period if it has ended). Each period is a
 * calendar day/week/month clipped to the budget's start and inclusive end.
 * Ranges are half-open and never overlap, so an expense counts in one period only.
 */
export function recentBudgetPeriods(
  period: BudgetPeriodName,
  today: Date,
  startDate: Date,
  endDate: Date | null,
  count: number,
): DateRange[] {
  const last = endDate && endDate < today ? endDate : today;
  if (last < startDate) return [];
  const endExclusive = endDate ? new Date(endDate.getTime() + 86_400_000) : null;
  const out: DateRange[] = [];
  let ref = last;
  while (out.length < count) {
    const base = calendarRange(period, ref);
    if (base.end <= startDate) break;
    const start = base.start < startDate ? startDate : base.start;
    const end = endExclusive && endExclusive < base.end ? endExclusive : base.end;
    out.push({ start, end });
    ref = new Date(base.start.getTime() - 86_400_000);
  }
  return out;
}

export type BudgetLifecycle = "running" | "scheduled" | "ended" | "paused";

export function budgetLifecycle(
  budget: { isActive: boolean; startDate: Date; endDate: Date | null },
  today: Date,
): BudgetLifecycle {
  if (budget.endDate && budget.endDate < today) return "ended";
  if (!budget.isActive) return "paused";
  if (budget.startDate > today) return "scheduled";
  return "running";
}

/** Do two budgets' date spans share at least one day? Missing end = open-ended. */
export function spansOverlap(aStart: Date, aEnd: Date | null, bStart: Date, bEnd: Date | null) {
  return (aEnd === null || bStart <= aEnd) && (bEnd === null || aStart <= bEnd);
}
