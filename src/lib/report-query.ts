import { addDays, addMonths, dateOnly, parseDateOnly, startOfMonth, toISODate } from "@/lib/dates";
import { PAYMENT_METHODS, type PaymentMethodValue } from "@/lib/expense-options";

/**
 * Report filters live in the URL (and are reused by the export links), so a
 * report can be bookmarked and the downloaded file always matches the screen.
 */

export const REPORT_PRESETS = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_3_months", label: "Last 3 months" },
  { value: "last_6_months", label: "Last 6 months" },
  { value: "this_year", label: "This year" },
  { value: "last_12_months", label: "Last 12 months" },
  { value: "custom", label: "Custom range" },
] as const;

export type ReportPreset = (typeof REPORT_PRESETS)[number]["value"];
export const DEFAULT_PRESET = "last_6_months" satisfies ReportPreset;

/** Longest custom range, to keep reports and exports a sensible size. */
export const MAX_RANGE_DAYS = 366 * 5;

export type ReportFilters = {
  preset: ReportPreset;
  /** Inclusive first and last day, "YYYY-MM-DD". */
  from: string;
  to: string;
  category: string;
  method: PaymentMethodValue | "";
};

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: RawParams, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.trim() : "";
}

export function presetRange(preset: Exclude<ReportPreset, "custom">, today: Date): { from: Date; to: Date } {
  const month = startOfMonth(today);
  switch (preset) {
    case "this_month":
      return { from: month, to: today };
    case "last_month":
      return { from: addMonths(month, -1), to: addDays(month, -1) };
    case "last_3_months":
      return { from: addMonths(month, -2), to: today };
    case "last_6_months":
      return { from: addMonths(month, -5), to: today };
    case "this_year":
      return { from: dateOnly(today.getUTCFullYear(), 0, 1), to: today };
    case "last_12_months":
      return { from: addMonths(month, -11), to: today };
  }
}

export function parseReportFilters(params: RawParams, today: Date): ReportFilters {
  const presetRaw = read(params, "range");
  let preset: ReportPreset = REPORT_PRESETS.some((p) => p.value === presetRaw) ? (presetRaw as ReportPreset) : DEFAULT_PRESET;

  let from: Date;
  let to: Date;
  if (preset === "custom") {
    const f = parseDateOnly(read(params, "from"));
    const t = parseDateOnly(read(params, "to"));
    if (f && t && f.getUTCFullYear() >= 2000 && t.getUTCFullYear() <= 2100) {
      [from, to] = f <= t ? [f, t] : [t, f];
      if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_RANGE_DAYS) from = addDays(to, -MAX_RANGE_DAYS);
    } else {
      preset = DEFAULT_PRESET;
      ({ from, to } = presetRange(DEFAULT_PRESET, today));
    }
  } else {
    ({ from, to } = presetRange(preset as Exclude<ReportPreset, "custom">, today));
  }

  const categoryRaw = read(params, "category");
  const methodRaw = read(params, "method");
  return {
    preset,
    from: toISODate(from),
    to: toISODate(to),
    category: /^[a-f0-9]{24}$/i.test(categoryRaw) ? categoryRaw : "",
    method: PAYMENT_METHODS.some((m) => m.value === methodRaw) ? (methodRaw as PaymentMethodValue) : "",
  };
}

export function serializeReportFilters(f: ReportFilters): string {
  const params = new URLSearchParams();
  if (f.preset !== DEFAULT_PRESET) params.set("range", f.preset);
  if (f.preset === "custom") {
    params.set("from", f.from);
    params.set("to", f.to);
  }
  if (f.category) params.set("category", f.category);
  if (f.method) params.set("method", f.method);
  return params.toString();
}
