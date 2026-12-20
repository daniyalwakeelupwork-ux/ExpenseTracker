import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly } from "@/lib/dates";
import { registerConsumer } from "@/server/auth/register";
import { createBudget, setBudgetActive, updateBudget } from "@/server/budgets";
import { ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { createExpense, deleteExpense, updateExpense } from "@/server/expenses";
import {
  listNotifications,
  markAllRead,
  setNotificationRead,
  syncNotifications,
  unreadCount,
} from "@/server/notifications";
import { db, resetDatabase } from "./helpers";

const d = (s: string) => parseDateOnly(s)!;
const TODAY = d("2026-12-13");

let me: string;
let other: string;
let food: string;
let transport: string;

const budgetForm = (overrides: Record<string, string> = {}) => ({
  name: "Groceries",
  amount: "1000",
  scope: "CATEGORY",
  categoryId: food,
  period: "MONTHLY",
  startDate: "2026-11-01",
  ends: "never",
  endDate: "",
  ...overrides,
});

async function budget(userId = me, overrides: Record<string, string> = {}) {
  const r = await createBudget(db, userId, budgetForm(overrides));
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.budgetId;
}

async function spend(amount: string, date = "2026-12-10", categoryId = food, userId = me) {
  const r = await createExpense(
    db,
    userId,
    { title: "Spend", amount, categoryId, date, paymentMethod: "CASH", notes: "" },
    d("2027-12-31"), // allows the January expense in the new-period test
  );
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.expenseId;
}

/** Money is formatted with a non-breaking space after the currency symbol. */
const plain = (s: string | undefined) => (s ?? "").replace(/\u00a0/g, " ");

const sync = (userId = me, today = TODAY) => syncNotifications(db, userId, today);
const alerts = (userId = me) =>
  db.notification.findMany({
    where: { userId, type: { in: ["BUDGET_WARNING", "BUDGET_EXCEEDED"] } },
    orderBy: { createdAt: "asc" },
  });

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

describe("budget alerts", () => {
  it("warns once at 80% and never duplicates, even when synced concurrently", async () => {
    const id = await budget();
    await spend("799.99");
    await sync();
    expect(await alerts()).toHaveLength(0);

    await spend("0.01"); // exactly 80%
    await Promise.all([sync(), sync(), sync(), sync(), sync()]);
    await sync();
    const list = await alerts();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      type: "BUDGET_WARNING",
      budgetId: id,
      threshold: 80,
      periodStart: d("2026-12-01"),
      title: "“Groceries” is nearly used",
    });
    expect(plain(list[0]?.message)).toContain("80% of the Rs 1,000.00 monthly limit for 1–31 Dec");
  });

  it("at exactly 100% is still a warning; above 100% is exceeded", async () => {
    await budget();
    await spend("1000");
    await sync();
    expect((await alerts()).map((n) => n.type)).toEqual(["BUDGET_WARNING"]);
    await spend("0.01");
    await sync();
    expect((await alerts()).map((n) => n.type).sort()).toEqual(["BUDGET_EXCEEDED", "BUDGET_WARNING"]);
  });

  it("goes straight to exceeded without a warning when one expense jumps past 100%", async () => {
    await budget();
    await spend("1500");
    await sync();
    expect((await alerts()).map((n) => n.type)).toEqual(["BUDGET_EXCEEDED"]);
  });

  it("only counts the budget's own category and user", async () => {
    await budget();
    await spend("5000", "2026-12-10", transport);
    await spend("5000", "2026-12-10", food, other);
    await sync();
    expect(await alerts()).toHaveLength(0);
  });

  it("stays consistent when expenses are edited or deleted", async () => {
    await budget();
    const big = await spend("900");
    const small = await spend("200");
    await sync();
    expect((await alerts()).map((n) => n.type)).toEqual(["BUDGET_EXCEEDED"]);

    // Delete back down to 90%: exceeded is no longer true, warning now is.
    await deleteExpense(db, me, small);
    await sync();
    expect((await alerts()).map((n) => n.type)).toEqual(["BUDGET_WARNING"]);

    // Edit down to 50%: no alerts at all.
    await updateExpense(db, me, big, { title: "Spend", amount: "500", categoryId: food, date: "2026-12-10", paymentMethod: "CASH", notes: "" }, TODAY);
    await sync();
    expect(await alerts()).toHaveLength(0);

    // Moving it to another category also counts as a change.
    await updateExpense(db, me, big, { title: "Spend", amount: "950", categoryId: food, date: "2026-12-10", paymentMethod: "CASH", notes: "" }, TODAY);
    await sync();
    expect(await alerts()).toHaveLength(1);
    await updateExpense(db, me, big, { title: "Spend", amount: "950", categoryId: transport, date: "2026-12-10", paymentMethod: "CASH", notes: "" }, TODAY);
    await sync();
    expect(await alerts()).toHaveLength(0);
  });

  it("re-words alerts when the budget's limit changes, and retracts them when it rises enough", async () => {
    const id = await budget();
    await spend("850");
    await sync();
    await updateBudget(db, me, id, budgetForm({ amount: "1050", name: "Food" }));
    await sync();
    const [alert] = await alerts();
    expect(alert?.title).toBe("“Food” is nearly used");
    expect(plain(alert?.message)).toContain("Rs 1,050.00");
    await updateBudget(db, me, id, budgetForm({ amount: "2000" }));
    await sync();
    expect(await alerts()).toHaveLength(0);
  });

  it("alerts again in a new period, with its own key", async () => {
    await budget();
    await spend("900", "2026-12-10");
    await sync();
    await spend("900", "2027-01-05");
    await sync(me, d("2027-01-06"));
    const list = await alerts();
    expect(list.map((n) => n.periodStart?.toISOString().slice(0, 10))).toEqual(["2026-12-01", "2027-01-01"]);
    expect(new Set(list.map((n) => n.dedupeKey)).size).toBe(2);
  });

  it("doesn't alert for paused budgets", async () => {
    const id = await budget();
    await setBudgetActive(db, me, id, false);
    await spend("5000");
    await sync();
    expect(await alerts()).toHaveLength(0);
  });
});

describe("milestones", () => {
  it("announces the first expense, then only the highest count reached", async () => {
    await spend("10");
    await sync();
    const titles = async () =>
      (await db.notification.findMany({ where: { userId: me, type: "MILESTONE" }, orderBy: { createdAt: "asc" } })).map((n) => n.title);
    expect(await titles()).toEqual(["Your first expense is recorded"]);
    for (let i = 0; i < 11; i++) await spend("1");
    await sync();
    await sync();
    expect(await titles()).toEqual(["Your first expense is recorded", "10 expenses recorded"]);
  });

  it("celebrates a finished period within budget, and withdraws it if that period goes over", async () => {
    await budget();
    const nov = await spend("400", "2026-11-20");
    await sync();
    const within = () => db.notification.findMany({ where: { userId: me, title: { startsWith: "You stayed within" } } });
    const [m] = await within();
    expect(plain(m?.message)).toBe("You spent Rs 400.00 of Rs 1,000.00 for 1–30 Nov.");
    await updateExpense(db, me, nov, { title: "Spend", amount: "1400", categoryId: food, date: "2026-11-20", paymentMethod: "CASH", notes: "" }, TODAY);
    await sync();
    expect(await within()).toHaveLength(0);
  });
});

describe("welcome notice", () => {
  it("is sent once on registration", async () => {
    const r = await registerConsumer(db, { name: "New Person", email: "new@example.com", password: "Strong123", confirmPassword: "Strong123" });
    if (!r.ok) throw new Error("registration failed");
    const notes = await db.notification.findMany({ where: { userId: r.userId } });
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ type: "SYSTEM", title: "Welcome to EXPENSE TRACKER" });
    expect(notes[0]?.message).toContain("Email and push notifications aren’t available");
  });
});

describe("reading and marking", () => {
  beforeEach(async () => {
    await budget();
    await spend("1500");
    await sync(); // exceeded + first-expense milestone
    await spend("1500", "2026-12-10", food, other);
    await budget(other);
    await sync(other);
  });

  it("counts and lists only the user's own notifications", async () => {
    expect(await unreadCount(db, me)).toBe(2);
    const list = await listNotifications(db, me);
    expect(list.items.map((n) => n.type).sort()).toEqual(["BUDGET_EXCEEDED", "MILESTONE"]);
    expect(list.items.find((n) => n.type === "BUDGET_EXCEEDED")?.href).toMatch(/^\/budgets\/[a-f0-9]{24}$/);
  });

  it("marks one read and unread, but never another user's", async () => {
    const theirs = await db.notification.findFirstOrThrow({ where: { userId: other } });
    expect(await setNotificationRead(db, me, theirs.id, true)).toBe(false);
    expect((await db.notification.findUniqueOrThrow({ where: { id: theirs.id } })).readAt).toBeNull();

    const mine = (await listNotifications(db, me)).items[0]!;
    expect(await setNotificationRead(db, me, mine.id, true)).toBe(true);
    expect(await unreadCount(db, me)).toBe(1);
    expect((await listNotifications(db, me, { unreadOnly: true })).items).toHaveLength(1);
    expect(await setNotificationRead(db, me, mine.id, false)).toBe(true);
    expect(await unreadCount(db, me)).toBe(2);
  });

  it("marks all read for the user only", async () => {
    expect(await markAllRead(db, me)).toBe(2);
    expect(await unreadCount(db, me)).toBe(0);
    expect(await unreadCount(db, other)).toBeGreaterThan(0);
  });

  it("keeps an alert's read state when it is re-synced", async () => {
    await markAllRead(db, me);
    await sync();
    expect(await unreadCount(db, me)).toBe(0);
  });
});
