const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** Calendar dates are stored as UTC midnight, so always format them in UTC. */
export const formatShortDate = (d: Date | string) => shortDate.format(new Date(d));
export const formatLongDate = (d: Date | string) => longDate.format(new Date(d));

/** "2026-12" → "Dec" / "December 2026" */
export const formatMonthKeyShort = (key: string) => monthShort.format(new Date(`${key}-01T00:00:00Z`));
export const formatMonthKeyLong = (key: string) => monthLong.format(new Date(`${key}-01T00:00:00Z`));

export function formatPercent(value: number, digits = 0) {
  return `${value.toFixed(digits)}%`;
}

/** Compact relative time for timestamps: "just now", "5 min ago", "3 h ago", "2 days ago", then a date. */
export function formatRelativeTime(date: Date | string, now = new Date()) {
  const diff = Math.max(0, now.getTime() - new Date(date).getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(date));
}

/** "1–31 Dec" style label for an inclusive date range ("13 Dec" when it is one day). */
export function formatDateRange(start: Date | string, last: Date | string) {
  const a = new Date(start);
  const b = new Date(last);
  if (a.getTime() === b.getTime()) return formatShortDate(a);
  const sameMonth = a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
  return sameMonth ? `${a.getUTCDate()}–${formatShortDate(b)}` : `${formatShortDate(a)}–${formatShortDate(b)}`;
}

/** "14 Dec 2026, 09:41" for timestamps, in the given time zone. */
export function formatDateTime(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(date));
}

/** "14 December 2026" for a timestamp (not a calendar date), in the given time zone. */
export function formatDateIn(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone }).format(new Date(date));
}
