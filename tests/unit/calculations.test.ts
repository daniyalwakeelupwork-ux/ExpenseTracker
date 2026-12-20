import { budgetState, currentBudgetPeriod } from "@/lib/budget";
import {
  addDays,
  monthRange,
  parseDateOnly,
  periodToDateComparison,
  recentMonthKeys,
  startOfWeek,
  todayInTimeZone,
  toISODate,
  weekRange,
} from "@/lib/dates";
import { formatMoney, parseAmountToMinor, percentChange } from "@/lib/money";
import { expenseFormSchema } from "@/lib/validation/expense";

const d = (s: string) => parseDateOnly(s)!;
const iso = toISODate;

describe("dates", () => {
  it("resolves today in the app time zone, not the server's", () => {
    // 20:30 UTC on 13 Dec is already 14 Dec in Karachi (UTC+5).
    const now = new Date("2026-12-13T20:30:00Z");
    expect(iso(todayInTimeZone("Asia/Karachi", now))).toBe("2026-12-14");
    expect(iso(todayInTimeZone("UTC", now))).toBe("2026-12-13");
    expect(iso(todayInTimeZone("America/New_York", now))).toBe("2026-12-13");
  });

  it("parses only real calendar dates", () => {
    expect(parseDateOnly("2026-02-28")).not.toBeNull();
    expect(parseDateOnly("2026-02-29")).toBeNull();
    expect(parseDateOnly("2028-02-29")).not.toBeNull();
    expect(parseDateOnly("2026-13-01")).toBeNull();
    expect(parseDateOnly("13/12/2026")).toBeNull();
  });

  it("starts weeks on Monday", () => {
    expect(iso(startOfWeek(d("2026-12-13")))).toBe("2026-12-07"); // Sunday → previous Monday
    expect(iso(startOfWeek(d("2026-12-14")))).toBe("2026-12-14"); // Monday
    const w = weekRange(d("2026-12-31"));
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-28", "2027-01-04"]); // crosses the year
  });

  it("uses half-open month ranges so the last day counts exactly once", () => {
    const m = monthRange(d("2026-12-31"));
    expect([iso(m.start), iso(m.end)]).toEqual(["2026-12-01", "2027-01-01"]);
    const feb = monthRange(d("2028-02-10"));
    expect([iso(feb.start), iso(feb.end)]).toEqual(["2028-02-01", "2028-03-01"]);
  });

  it("compares month-to-date with the same number of days last month, clipped to its length", () => {
    const c = periodToDateComparison(d("2026-12-13"), "month");
    expect([iso(c.current.start), iso(c.current.end)]).toEqual(["2026-12-01", "2026-12-14"]);
    expect([iso(c.previous.start), iso(c.previous.end)]).toEqual(["2026-11-01", "2026-11-14"]);
    const endOfMonth = periodToDateComparison(d("2026-03-31"), "month");
    expect([iso(endOfMonth.previous.start), iso(endOfMonth.previous.end)]).toEqual(["2026-02-01", "2026-03-01"]);
  });

  it("compares week-to-date with the same weekdays last week", () => {
    const c = periodToDateComparison(d("2026-12-10"), "week"); // Thursday
    expect([iso(c.current.start), iso(c.current.end)]).toEqual(["2026-12-07", "2026-12-11"]);
    expect([iso(c.previous.start), iso(c.previous.end)]).toEqual(["2026-11-30", "2026-12-04"]);
  });

  it("lists the trend months across a year boundary", () => {
    expect(recentMonthKeys(d("2027-02-15"), 6)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("money", () => {
  it("parses typed amounts into exact minor units", () => {
    expect(parseAmountToMinor("1,250.5")).toBe(125050);
    expect(parseAmountToMinor(" 300 ")).toBe(30000);
    expect(parseAmountToMinor("0.1")).toBe(10);
    expect(parseAmountToMinor("19.99")).toBe(1999);
    expect(parseAmountToMinor("1.234")).toBeNull();
    expect(parseAmountToMinor("-5")).toBeNull();
    expect(parseAmountToMinor("abc")).toBeNull();
  });

  it("formats minor units as currency", () => {
    expect(formatMoney(125050, "PKR")).toMatch(/1,250\.50/);
    expect(formatMoney(125050, "USD")).toBe("$1,250.50");
  });

  it("returns no percentage change without a baseline", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(100, 0)).toBeNull();
  });
});

describe("budget rules", () => {
  it("warns from 80% through 100% and marks exceeded only above 100%", () => {
    expect(budgetState(7999, 10000)).toBe("on_track");
    expect(budgetState(8000, 10000)).toBe("warning");
    expect(budgetState(10000, 10000)).toBe("warning");
    expect(budgetState(10001, 10000)).toBe("exceeded");
  });

  it("aligns periods to the calendar and clips them to the budget's dates", () => {
    const today = d("2026-12-13");
    const monthly = currentBudgetPeriod("MONTHLY", today, d("2026-12-05"), null)!;
    expect([iso(monthly.start), iso(monthly.end)]).toEqual(["2026-12-05", "2027-01-01"]);
    const weekly = currentBudgetPeriod("WEEKLY", today, d("2026-01-01"), d("2026-12-10"));
    expect(weekly).toBeNull(); // ended before today
    const daily = currentBudgetPeriod("DAILY", today, d("2026-01-01"), null)!;
    expect([iso(daily.start), iso(daily.end)]).toEqual(["2026-12-13", "2026-12-14"]);
    const endsMidMonth = currentBudgetPeriod("MONTHLY", today, d("2026-12-01"), d("2026-12-20"))!;
    expect(iso(endsMidMonth.end)).toBe(iso(addDays(d("2026-12-20"), 1)));
    expect(currentBudgetPeriod("MONTHLY", today, d("2026-12-14"), null)).toBeNull(); // not started
  });
});

describe("expense form validation", () => {
  const valid = {
    title: "Groceries",
    amount: "1,250.50",
    categoryId: "a".repeat(24),
    date: "2026-12-13",
    paymentMethod: "CASH",
    notes: "",
  };

  it("accepts a valid expense", () => {
    expect(expenseFormSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["title", ""],
    ["amount", "0"],
    ["amount", "12.345"],
    ["amount", "99999999999"],
    ["categoryId", "not-an-id"],
    ["date", "2026-02-30"],
    ["paymentMethod", "CHEQUE"],
  ])("rejects %s = %j", (field, value) => {
    expect(expenseFormSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
  });
});
