import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PaymentMethod } from "@prisma/client";
import { parseDateOnly } from "@/lib/dates";
import {
  activeBudgetProgress,
  createBudget,
  deleteBudget,
  getBudgetDetail,
  listBudgets,
  setBudgetActive,
  updateBudget,
} from "@/server/budgets";
import { ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { db, resetDatabase } from "./helpers";

const d = (s: string) => parseDateOnly(s)!;
// Sunday 13 December 2026. ISO week = Mon 7 – Sun 13 Dec.
const TODAY = d("2026-12-13");

let me: string;
let other: string;
let food: string;
let transport: string;

const form = (overrides: Record<string, string> = {}) => ({
  name: "Household",
  amount: "10,000",
  scope: "OVERALL",
  categoryId: "",
  period: "MONTHLY",
  startDate: "2026-12-01",
  ends: "never",
  endDate: "",
  ...overrides,
});

async function make(userId: string, overrides: Record<string, string> = {}) {
  const r = await createBudget(db, userId, form(overrides));
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.budgetId;
}

async function spend(userId: string, date: string, amountMinor: number, categoryId: string, paymentMethod: PaymentMethod = "CASH") {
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

describe("validation", () => {
  it("requires a category for category budgets and ignores it for overall ones", async () => {
    expect(await createBudget(db, me, form({ scope: "CATEGORY" }))).toMatchObject({
      ok: false,
      fieldErrors: { categoryId: "Choose a category" },
    });
    const id = await make(me, { categoryId: food });
    expect((await db.budget.findUniqueOrThrow({ where: { id } })).categoryId).toBeNull();
  });

  it("rejects end dates before the start, zero limits and unknown periods", async () => {
    const r = await createBudget(db, me, form({ amount: "0", period: "YEARLY" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.fieldErrors).sort()).toEqual(["amount", "period"]);
    expect(await createBudget(db, me, form({ ends: "on_date", endDate: "2026-11-30" }))).toMatchObject({
      ok: false,
      fieldErrors: { endDate: "The end date can’t be before the start date" },
    });
    expect(await createBudget(db, me, form({ ends: "on_date", endDate: "" }))).toMatchObject({
      fieldErrors: { endDate: "Choose an end date" },
    });
  });

  it("refuses another user's private category", async () => {
    const theirs = await db.category.create({ data: { name: "Secret", nameKey: "secret", userId: other } });
    expect(await createBudget(db, me, form({ scope: "CATEGORY", categoryId: theirs.id }))).toMatchObject({
      ok: false,
      fieldErrors: { categoryId: "Choose one of your categories" },
    });
  });

  it("ignores a userId in the input", async () => {
    const id = await make(me, { userId: other } as Record<string, string>);
    expect((await db.budget.findUniqueOrThrow({ where: { id } })).userId).toBe(me);
  });
});

describe("no double counting between budgets", () => {
  it("refuses a second budget of the same kind over the same days", async () => {
    await make(me);
    const dup = await createBudget(db, me, form({ name: "Again", startDate: "2027-03-01" }));
    expect(dup).toMatchObject({ ok: false });
    if (!dup.ok) expect(dup.error).toContain("“Household”");
  });

  it("allows different periods, different categories and back-to-back date ranges", async () => {
    await make(me, { ends: "on_date", endDate: "2026-11-30", startDate: "2026-01-01", name: "Old" });
    await make(me, { name: "New" }); // starts 1 Dec, right after "Old" ends
    await make(me, { name: "Weekly", period: "WEEKLY" });
    await make(me, { name: "Food", scope: "CATEGORY", categoryId: food });
    await make(me, { name: "Transport", scope: "CATEGORY", categoryId: transport });
    expect(await createBudget(db, me, form({ name: "Food 2", scope: "CATEGORY", categoryId: food }))).toMatchObject({ ok: false });
    // Another user's budgets never conflict with mine.
    await expect(make(other)).resolves.toBeTruthy();
  });

  it("doesn't treat a budget as overlapping itself when edited", async () => {
    const id = await make(me);
    expect(await updateBudget(db, me, id, form({ amount: "12000" }))).toEqual({ ok: true, budgetId: id });
  });
});

describe("progress", () => {
  beforeEach(async () => {
    await spend(me, "2026-12-13", 2_000_00, food);
    await spend(me, "2026-12-07", 1_000_00, transport);
    await spend(me, "2026-12-06", 3_000_00, food); // previous week, same month
    await spend(me, "2026-11-30", 9_000_00, food); // previous month
    await spend(other, "2026-12-10", 99_000_00, food); // someone else
  });

  it("counts each budget's own period and scope", async () => {
    await make(me, { name: "Month", amount: "10000" });
    await make(me, { name: "Week", period: "WEEKLY", amount: "2500" });
    await make(me, { name: "Food month", scope: "CATEGORY", categoryId: food, amount: "6250" });
    await make(me, { name: "Today", period: "DAILY", amount: "2000" });

    const byName = Object.fromEntries((await activeBudgetProgress(db, me, TODAY)).map((b) => [b.name, b]));
    expect(byName.Month).toMatchObject({ spentMinor: 6_000_00, remainingMinor: 4_000_00, state: "on_track" });
    expect(byName.Week).toMatchObject({ spentMinor: 3_000_00, state: "exceeded", remainingMinor: -500_00 });
    expect(byName["Food month"]).toMatchObject({ spentMinor: 5_000_00, percent: 80, state: "warning" });
    expect(byName.Today).toMatchObject({ spentMinor: 2_000_00, percent: 100, state: "warning" });
  });

  it("clips the first period to the start date", async () => {
    await make(me, { name: "From the 7th", startDate: "2026-12-07" });
    const [b] = await activeBudgetProgress(db, me, TODAY);
    expect(b?.periodStart).toEqual(d("2026-12-07"));
    expect(b?.spentMinor).toBe(3_000_00);
  });

  it("tracks only running, active budgets", async () => {
    const paused = await make(me, { name: "Paused" });
    await setBudgetActive(db, me, paused, false);
    await make(me, { name: "Later", period: "WEEKLY", startDate: "2027-01-01" });
    await make(me, { name: "Over", period: "DAILY", startDate: "2026-11-01", ends: "on_date", endDate: "2026-11-30" });
    expect(await activeBudgetProgress(db, me, TODAY)).toEqual([]);

    const list = Object.fromEntries((await listBudgets(db, me, TODAY)).map((b) => [b.name, b.lifecycle]));
    expect(list).toEqual({ Paused: "paused", Later: "scheduled", Over: "ended" });
  });

  it("shows recent periods and exactly the expenses it counted", async () => {
    const id = await make(me, { scope: "CATEGORY", categoryId: food, startDate: "2026-11-15", amount: "8000" });
    const detail = (await getBudgetDetail(db, me, id, TODAY))!;
    expect(detail.history.map((h) => [h.start, h.last, h.spentMinor, h.state])).toEqual([
      ["2026-12-01", "2026-12-31", 5_000_00, "on_track"],
      ["2026-11-15", "2026-11-30", 9_000_00, "exceeded"],
    ]);
    expect(detail.history[0]?.current).toBe(true);
    expect(detail.counted.map((e) => e.date)).toEqual(["2026-12-13", "2026-12-06"]);
    expect(detail.countedTotal).toBe(detail.counted.reduce((s, e) => s + e.amountMinor, 0));
  });

  it("ended budgets report their last period", async () => {
    const id = await make(me, { period: "WEEKLY", startDate: "2026-11-23", ends: "on_date", endDate: "2026-12-02" });
    const detail = (await getBudgetDetail(db, me, id, TODAY))!;
    expect(detail.lifecycle).toBe("ended");
    expect(detail.progress).toBeNull();
    expect(detail.history.map((h) => [h.start, h.last])).toEqual([
      ["2026-11-30", "2026-12-02"],
      ["2026-11-23", "2026-11-29"],
    ]);
    expect(detail.history[0]?.spentMinor).toBe(9_000_00);
  });
});

describe("ownership", () => {
  it("lets only the owner read, edit, pause or delete a budget", async () => {
    const id = await make(me);
    expect(await getBudgetDetail(db, other, id, TODAY)).toBeNull();
    expect(await updateBudget(db, other, id, form({ name: "Mine" }))).toMatchObject({ notFound: true });
    expect(await setBudgetActive(db, other, id, false)).toEqual({ ok: false });
    expect(await deleteBudget(db, other, id)).toEqual({ ok: false });
    expect(await db.budget.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: "Household", isActive: true });
  });

  it("deleting a budget removes its alerts but no expenses", async () => {
    const id = await make(me);
    await spend(me, "2026-12-10", 100, food);
    await db.notification.create({
      data: { userId: me, type: "BUDGET_WARNING", title: "t", message: "m", budgetId: id, dedupeKey: `${id}:x:80` },
    });
    expect(await deleteBudget(db, me, id)).toEqual({ ok: true, name: "Household" });
    expect(await db.notification.count()).toBe(0);
    expect(await db.expense.count()).toBe(1);
  });
});
