import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PaymentMethod } from "@prisma/client";
import { parseDateOnly } from "@/lib/dates";
import { ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { getDashboardData } from "@/server/dashboard";
import { createExpense } from "@/server/expenses";
import { db, resetDatabase } from "./helpers";

const d = (s: string) => parseDateOnly(s)!;
// Sunday 13 December 2026. Week = Mon 7 Dec – Sun 13 Dec.
const TODAY = d("2026-12-13");

let me: string;
let other: string;
let food: string;
let transport: string;

async function addExpense(userId: string, date: string, amountMinor: number, categoryId: string, paymentMethod: PaymentMethod = "CASH") {
  await db.expense.create({ data: { userId, title: `E ${date}`, amountMinor, categoryId, date: d(date), paymentMethod } });
}

beforeEach(async () => {
  await resetDatabase();
  await ensureDefaultCategories(db);
  me = (await db.user.create({ data: { name: "Me", email: "me@example.com", passwordHash: "x" } })).id;
  other = (await db.user.create({ data: { name: "Other", email: "other@example.com", passwordHash: "x" } })).id;
  const cats = await listCategoriesForUser(db, me);
  food = cats.find((c) => c.name === "Food")!.id;
  transport = cats.find((c) => c.name === "Transportation")!.id;
});
afterAll(() => db.$disconnect());

describe("dashboard totals", () => {
  beforeEach(async () => {
    await addExpense(me, "2026-12-13", 10_000, food, "CASH"); // today (Sunday)
    await addExpense(me, "2026-12-07", 20_000, transport, "DEBIT_CARD"); // Monday, start of week
    await addExpense(me, "2026-12-06", 30_000, food, "DIGITAL_WALLET"); // previous Sunday: month, not week
    await addExpense(me, "2026-12-01", 5_000, food, "CASH"); // first day of month
    await addExpense(me, "2026-11-30", 40_000, food, "CASH"); // previous month, last day
    await addExpense(me, "2026-11-10", 15_000, transport, "CASH"); // previous month, inside MTD window
    await addExpense(me, "2026-11-20", 99_000, food, "CASH"); // previous month, outside MTD window
    await addExpense(me, "2026-06-15", 7_000, food, "CASH"); // older than the 6-month trend
    // Another user's spending must never leak in.
    await addExpense(other, "2026-12-10", 1_000_000, food, "CASH");
  });

  it("counts month and week totals with consistent boundaries", async () => {
    const data = await getDashboardData(db, me, TODAY);
    expect(data.summary.monthTotalMinor).toBe(65_000); // 13, 7, 6, 1 Dec
    expect(data.summary.monthCount).toBe(4);
    expect(data.summary.weekTotalMinor).toBe(30_000); // 7 and 13 Dec only
    expect(data.summary.weekCount).toBe(2);
  });

  it("compares with the same span of the previous period", async () => {
    const data = await getDashboardData(db, me, TODAY);
    // 1–13 Dec = 65,000 vs 1–13 Nov = 15,000 → +333.3%
    expect(data.summary.monthPrevToDateMinor).toBe(15_000);
    expect(data.summary.monthChangePct).toBeCloseTo(333.33, 1);
    // Week to date (Mon–Sun, 7 days) 30,000 vs 30 Nov–6 Dec = 40,000 + 5,000 + 30,000 = 75,000
    expect(data.summary.weekPrevToDateMinor).toBe(75_000);
    expect(data.summary.weekChangePct).toBeCloseTo(-60, 5);
  });

  it("builds a zero-filled six-month trend", async () => {
    const data = await getDashboardData(db, me, TODAY);
    expect(data.trend).toEqual([
      { month: "2026-07", totalMinor: 0 },
      { month: "2026-08", totalMinor: 0 },
      { month: "2026-09", totalMinor: 0 },
      { month: "2026-10", totalMinor: 0 },
      { month: "2026-11", totalMinor: 154_000 },
      { month: "2026-12", totalMinor: 65_000 },
    ]);
  });

  it("breaks the month down by category and payment method", async () => {
    const data = await getDashboardData(db, me, TODAY);
    expect(data.byCategory.map((c) => [c.name, c.totalMinor])).toEqual([
      ["Food", 45_000],
      ["Transportation", 20_000],
    ]);
    const methods = Object.fromEntries(data.byPaymentMethod.map((m) => [m.method, [m.totalMinor, m.count]]));
    expect(methods).toEqual({ DIGITAL_WALLET: [30_000, 1], DEBIT_CARD: [20_000, 1], CASH: [15_000, 2] });
  });

  it("lists recent transactions newest first, only the user's own", async () => {
    const data = await getDashboardData(db, me, TODAY);
    expect(data.recent).toHaveLength(6);
    expect(data.recent[0]!.date.toISOString().slice(0, 10)).toBe("2026-12-13");
    expect(data.recent.every((r) => r.amountMinor !== 1_000_000)).toBe(true);
  });

  it("shows nothing from other users", async () => {
    const data = await getDashboardData(db, other, TODAY);
    expect(data.summary.monthTotalMinor).toBe(1_000_000);
    expect(data.recent).toHaveLength(1);
  });
});

describe("budget progress on the dashboard", () => {
  it("computes overall and category budgets, states and warnings", async () => {
    await addExpense(me, "2026-12-02", 80_000, food);
    await addExpense(me, "2026-12-03", 25_000, transport);
    await addExpense(me, "2026-12-13", 5_000, transport);
    await addExpense(me, "2026-11-28", 50_000, food); // previous month: must not count
    await addExpense(other, "2026-12-05", 999_999, transport); // other user: must not count

    const base = { userId: me, startDate: d("2026-01-01"), isActive: true };
    await db.budget.create({ data: { ...base, name: "Monthly", amountMinor: 200_000, scope: "OVERALL", period: "MONTHLY" } });
    await db.budget.create({
      data: { ...base, name: "Food", amountMinor: 100_000, scope: "CATEGORY", categoryId: food, period: "MONTHLY" },
    });
    await db.budget.create({
      data: { ...base, name: "Travel week", amountMinor: 4_000, scope: "CATEGORY", categoryId: transport, period: "WEEKLY" },
    });
    await db.budget.create({ data: { ...base, name: "Paused", amountMinor: 1, scope: "OVERALL", period: "DAILY", isActive: false } });

    const data = await getDashboardData(db, me, TODAY);
    const byName = Object.fromEntries(data.budgets.map((b) => [b.name, b]));
    expect(Object.keys(byName).sort()).toEqual(["Food", "Monthly", "Travel week"]);

    expect(byName.Monthly).toMatchObject({ spentMinor: 110_000, remainingMinor: 90_000, state: "on_track" });
    expect(byName.Food).toMatchObject({ spentMinor: 80_000, percent: 80, state: "warning" });
    expect(byName["Travel week"]).toMatchObject({ spentMinor: 5_000, remainingMinor: -1_000, state: "exceeded" });

    expect(data.summary.monthlyBudget?.name).toBe("Monthly");
    expect(data.warnings.map((w) => w.name)).toEqual(["Travel week", "Food"]);
  });
});

describe("notifications on the dashboard", () => {
  it("counts unread notifications whether readAt is missing or null", async () => {
    const base = { userId: me, type: "SYSTEM" as const, title: "t", message: "m" };
    await db.notification.create({ data: { ...base, dedupeKey: "a" } }); // readAt never set
    await db.notification.create({ data: { ...base, dedupeKey: "b", readAt: null } });
    await db.notification.create({ data: { ...base, dedupeKey: "c", readAt: new Date() } });
    await db.notification.create({ data: { ...base, userId: other, dedupeKey: "d" } });
    const data = await getDashboardData(db, me, TODAY);
    expect(data.unreadCount).toBe(2);
    expect(data.notifications).toHaveLength(3);
  });
});

describe("quick add", () => {
  it("creates an expense owned by the signed-in user", async () => {
    const result = await createExpense(
      db,
      me,
      { title: " Lunch ", amount: "1,250.50", categoryId: food, date: "2026-12-13", paymentMethod: "CASH", notes: "", userId: other },
      TODAY,
    );
    expect(result.ok).toBe(true);
    const saved = await db.expense.findFirstOrThrow({ where: { userId: me } });
    expect(saved).toMatchObject({ title: "Lunch", amountMinor: 125_050, notes: null });
    expect(await db.expense.count({ where: { userId: other } })).toBe(0);
  });

  it("refuses another user's private category and future dates", async () => {
    const theirs = await db.category.create({ data: { name: "Secret", nameKey: "secret", userId: other } });
    const base = { title: "x", amount: "10", date: "2026-12-13", paymentMethod: "CASH", notes: "" };
    const r1 = await createExpense(db, me, { ...base, categoryId: theirs.id }, TODAY);
    expect(r1).toEqual({ ok: false, fieldErrors: { categoryId: "Choose one of your categories" } });
    const r2 = await createExpense(db, me, { ...base, categoryId: food, date: "2026-12-14" }, TODAY);
    expect(r2.ok).toBe(false);
    expect(await db.expense.count()).toBe(0);
  });

  it("creates the shared default categories exactly once", async () => {
    await Promise.all([ensureDefaultCategories(db), ensureDefaultCategories(db)]);
    expect(await db.category.count({ where: { isSystem: true } })).toBe(11);
  });
});
