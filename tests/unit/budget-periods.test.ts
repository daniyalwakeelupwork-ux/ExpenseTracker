import { budgetLifecycle, recentBudgetPeriods, spansOverlap } from "@/lib/budget";
import { parseDateOnly } from "@/lib/dates";
import { budgetFormSchema } from "@/lib/validation/budget";

const d = (s: string) => parseDateOnly(s)!;
const iso = (r: { start: Date; end: Date }) => [r.start.toISOString().slice(0, 10), r.end.toISOString().slice(0, 10)];

describe("recentBudgetPeriods", () => {
  it("walks back through calendar months, clipped to the start", () => {
    expect(recentBudgetPeriods("MONTHLY", d("2026-12-13"), d("2026-10-20"), null, 6).map(iso)).toEqual([
      ["2026-12-01", "2027-01-01"],
      ["2026-11-01", "2026-12-01"],
      ["2026-10-20", "2026-11-01"],
    ]);
  });

  it("uses Monday-to-Sunday weeks, including across a year boundary", () => {
    expect(recentBudgetPeriods("WEEKLY", d("2027-01-03"), d("2026-12-01"), null, 2).map(iso)).toEqual([
      ["2026-12-28", "2027-01-04"],
      ["2026-12-21", "2026-12-28"],
    ]);
  });

  it("stops at an inclusive end date and returns nothing before the start", () => {
    expect(recentBudgetPeriods("DAILY", d("2026-12-13"), d("2026-12-01"), d("2026-12-02"), 5).map(iso)).toEqual([
      ["2026-12-02", "2026-12-03"],
      ["2026-12-01", "2026-12-02"],
    ]);
    expect(recentBudgetPeriods("MONTHLY", d("2026-12-13"), d("2027-01-01"), null, 3)).toEqual([]);
  });

  it("produces periods that never overlap", () => {
    const periods = recentBudgetPeriods("WEEKLY", d("2026-12-13"), d("2026-01-01"), null, 52);
    for (let i = 1; i < periods.length; i++) expect(periods[i]!.end.getTime()).toBe(periods[i - 1]!.start.getTime());
  });
});

describe("budgetLifecycle", () => {
  const today = d("2026-12-13");
  it.each([
    [{ isActive: true, startDate: d("2026-12-01"), endDate: null }, "running"],
    [{ isActive: true, startDate: d("2026-12-14"), endDate: null }, "scheduled"],
    [{ isActive: false, startDate: d("2026-12-01"), endDate: null }, "paused"],
    [{ isActive: true, startDate: d("2026-11-01"), endDate: d("2026-12-12") }, "ended"],
    [{ isActive: true, startDate: d("2026-11-01"), endDate: d("2026-12-13") }, "running"],
  ] as const)("%o → %s", (budget, expected) => {
    expect(budgetLifecycle(budget, today)).toBe(expected);
  });
});

describe("spansOverlap", () => {
  it("treats end dates as inclusive and missing ends as open", () => {
    expect(spansOverlap(d("2026-01-01"), d("2026-11-30"), d("2026-12-01"), null)).toBe(false);
    expect(spansOverlap(d("2026-01-01"), d("2026-12-01"), d("2026-12-01"), null)).toBe(true);
    expect(spansOverlap(d("2027-01-01"), null, d("2026-01-01"), null)).toBe(true);
    expect(spansOverlap(d("2027-01-01"), null, d("2026-01-01"), d("2026-12-31"))).toBe(false);
  });
});

describe("budgetFormSchema", () => {
  const base = { name: "B", amount: "100", scope: "OVERALL", categoryId: "", period: "WEEKLY", startDate: "2026-12-01", ends: "never", endDate: "" };
  it("accepts an open-ended overall budget and a one-day budget", () => {
    expect(budgetFormSchema.safeParse(base).success).toBe(true);
    expect(budgetFormSchema.safeParse({ ...base, ends: "on_date", endDate: "2026-12-01" }).success).toBe(true);
  });
  it("rejects impossible dates", () => {
    expect(budgetFormSchema.safeParse({ ...base, startDate: "2026-02-30" }).success).toBe(false);
    expect(budgetFormSchema.safeParse({ ...base, ends: "on_date", endDate: "2301-01-01" }).success).toBe(false);
  });
});

import { formatDateRange } from "@/lib/format";
describe("formatDateRange", () => {
  it("shortens ranges within one month", () => {
    expect(formatDateRange("2026-12-01", "2026-12-31")).toBe("1–31 Dec");
    expect(formatDateRange("2026-11-30", "2026-12-06")).toBe("30 Nov–6 Dec");
    expect(formatDateRange("2026-12-13", "2026-12-13")).toBe("13 Dec");
  });
});
