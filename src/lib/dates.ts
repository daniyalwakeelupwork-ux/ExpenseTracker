/**
 * Date-only arithmetic.
 *
 * Expense dates are calendar dates, stored as UTC midnight (e.g. 2026-12-13T00:00:00Z).
 * Every period boundary below is also a UTC-midnight date and every range is
 * half-open [start, end), so a date belongs to exactly one day/week/month and
 * nothing is counted twice. "Today" is resolved in the app's time zone.
 */

export type DateRange = { start: Date; end: Date };

const DAY_MS = 86_400_000;

export function dateOnly(year: number, monthIndex: number, day: number) {
  return new Date(Date.UTC(year, monthIndex, day));
}

/** The calendar date it currently is in `timeZone`, as a UTC-midnight Date. */
export function todayInTimeZone(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return dateOnly(get("year"), get("month") - 1, get("day"));
}

/** Parse "YYYY-MM-DD" strictly. Returns null for anything else, including 2026-02-30. */
export function parseDateOnly(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const date = dateOnly(y, mo, d);
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo && date.getUTCDate() === d ? date : null;
}

export function toISODate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addMonths(date: Date, months: number) {
  return dateOnly(date.getUTCFullYear(), date.getUTCMonth() + months, 1);
}

export function startOfMonth(date: Date) {
  return dateOnly(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** Weeks start on Monday (ISO 8601). */
export function startOfWeek(date: Date) {
  const offset = (date.getUTCDay() + 6) % 7;
  return addDays(dateOnly(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()), -offset);
}

export function dayRange(date: Date): DateRange {
  const start = dateOnly(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return { start, end: addDays(start, 1) };
}

export function weekRange(date: Date): DateRange {
  const start = startOfWeek(date);
  return { start, end: addDays(start, 7) };
}

export function monthRange(date: Date): DateRange {
  const start = startOfMonth(date);
  return { start, end: addMonths(start, 1) };
}

export function daysBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS);
}

/**
 * Period-to-date ranges for a fair comparison: this period from its start
 * through `today`, and the previous period over the same number of days
 * (clipped to the previous period's length, e.g. 31 Dec vs 30 Nov).
 */
export function periodToDateComparison(today: Date, period: "week" | "month") {
  const current = period === "week" ? weekRange(today) : monthRange(today);
  const elapsed = daysBetween(current.start, today) + 1;
  const previous =
    period === "week"
      ? weekRange(addDays(current.start, -1))
      : monthRange(addDays(current.start, -1));
  const prevLength = daysBetween(previous.start, previous.end);
  return {
    current: { start: current.start, end: addDays(current.start, elapsed) },
    previous: { start: previous.start, end: addDays(previous.start, Math.min(elapsed, prevLength)) },
  };
}

/** Month keys "YYYY-MM" for the `count` months ending with the month containing `today`. */
export function recentMonthKeys(today: Date, count: number) {
  const first = addMonths(startOfMonth(today), -(count - 1));
  return Array.from({ length: count }, (_, i) => toISODate(addMonths(first, i)).slice(0, 7));
}
