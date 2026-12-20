import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly } from "@/lib/dates";
import { EMPTY_EXPENSE_QUERY, parseExpenseQuery, type ExpenseQuery } from "@/lib/expense-query";
import { ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { createExpense, deleteExpense, getExpenseForUser, listExpenses, updateExpense } from "@/server/expenses";
import { receiptRoot, resolveReceiptPath } from "@/server/receipts";
import { db, resetDatabase } from "./helpers";

const TODAY = parseDateOnly("2026-12-13")!;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const PDF = new TextEncoder().encode("%PDF-1.4\n%fake but signed\n");

let me: string;
let other: string;
let food: string;
let transport: string;

const input = (overrides: Record<string, string> = {}) => ({
  title: "Groceries",
  amount: "1,250.50",
  categoryId: food,
  date: "2026-12-10",
  paymentMethod: "CASH",
  notes: "",
  ...overrides,
});

async function add(userId: string, overrides: Record<string, string> = {}, receipt?: File) {
  const result = await createExpense(db, userId, input(overrides), TODAY, receipt);
  if (!result.ok) throw new Error(JSON.stringify(result.fieldErrors));
  return result.expenseId;
}

const query = (q: Partial<ExpenseQuery>) => ({ ...EMPTY_EXPENSE_QUERY, ...q });

beforeEach(async () => {
  await resetDatabase();
  await rm(receiptRoot(), { recursive: true, force: true });
  await ensureDefaultCategories(db);
  me = (await db.user.create({ data: { name: "Me", email: "me@example.com", passwordHash: "x" } })).id;
  other = (await db.user.create({ data: { name: "Other", email: "other@example.com", passwordHash: "x" } })).id;
  const cats = await listCategoriesForUser(db, me);
  food = cats.find((c) => c.name === "Food")!.id;
  transport = cats.find((c) => c.name === "Transportation")!.id;
});
afterAll(async () => {
  await rm(receiptRoot(), { recursive: true, force: true });
  await db.$disconnect();
});

describe("creating expenses", () => {
  it("stores the amount in minor units for the session user", async () => {
    const id = await add(me);
    const saved = await db.expense.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({ userId: me, amountMinor: 125_050, title: "Groceries", notes: null });
  });

  it("rejects future dates, bad amounts and unknown payment methods", async () => {
    const result = await createExpense(
      db,
      me,
      input({ date: "2026-12-14", amount: "12.345", paymentMethod: "CHEQUE" }),
      TODAY,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["amount", "paymentMethod"]);
    const future = await createExpense(db, me, input({ date: "2026-12-14" }), TODAY);
    expect(future).toEqual({ ok: false, fieldErrors: { date: "The date can’t be in the future" } });
  });

  it("refuses another user's private category", async () => {
    const theirs = await db.category.create({ data: { name: "Secret", nameKey: "secret", userId: other } });
    const result = await createExpense(db, me, input({ categoryId: theirs.id }), TODAY);
    expect(result).toEqual({ ok: false, fieldErrors: { categoryId: "Choose one of your categories" } });
  });

  it("ignores any userId smuggled into the input", async () => {
    const id = await add(me, { userId: other } as Record<string, string>);
    expect((await db.expense.findUniqueOrThrow({ where: { id } })).userId).toBe(me);
  });
});

describe("ownership", () => {
  it("lets only the owner read, update or delete an expense", async () => {
    const id = await add(me);

    expect(await getExpenseForUser(db, other, id)).toBeNull();
    expect(await updateExpense(db, other, id, input({ title: "Hacked" }), TODAY)).toMatchObject({ ok: false, notFound: true });
    expect(await deleteExpense(db, other, id)).toEqual({ ok: false });
    expect((await db.expense.findUniqueOrThrow({ where: { id } })).title).toBe("Groceries");

    expect(await updateExpense(db, me, id, input({ title: "Weekly shop", amount: "99" }), TODAY)).toEqual({ ok: true, expenseId: id });
    expect(await db.expense.findUniqueOrThrow({ where: { id } })).toMatchObject({ title: "Weekly shop", amountMinor: 9_900 });

    expect(await deleteExpense(db, me, id)).toEqual({ ok: true, title: "Weekly shop" });
    expect(await db.expense.count()).toBe(0);
  });

  it("treats malformed ids as not found", async () => {
    expect(await getExpenseForUser(db, me, "../../etc")).toBeNull();
    expect(await deleteExpense(db, me, "{$ne:null}")).toEqual({ ok: false });
  });
});

describe("listing expenses", () => {
  beforeEach(async () => {
    await add(me, { title: "Fuel (Shell)", amount: "6500", categoryId: transport, date: "2026-12-12", paymentMethod: "DEBIT_CARD" });
    await add(me, { title: "Weekly groceries", amount: "8420", date: "2026-12-13", notes: "Bought rice and FRUIT" });
    await add(me, { title: "Dinner out", amount: "4200", date: "2026-12-01", paymentMethod: "CREDIT_CARD" });
    await add(me, { title: "Bus pass", amount: "950", categoryId: transport, date: "2026-11-30" });
    await add(other, { title: "Other person's groceries", amount: "1000000" });
  });

  it("never includes another user's expenses", async () => {
    const list = await listExpenses(db, me, query({}));
    expect(list.total).toBe(4);
    expect(list.rows.map((r) => r.title)).not.toContain("Other person's groceries");
    expect(list.totalMinor).toBe(650_000 + 842_000 + 420_000 + 95_000);
  });

  it("searches titles and notes case-insensitively, treating regex characters literally", async () => {
    expect((await listExpenses(db, me, query({ q: "GROCER" }))).rows.map((r) => r.title)).toEqual(["Weekly groceries"]);
    expect((await listExpenses(db, me, query({ q: "fruit" }))).total).toBe(1);
    expect((await listExpenses(db, me, query({ q: "(shell)" }))).rows.map((r) => r.title)).toEqual(["Fuel (Shell)"]);
    expect((await listExpenses(db, me, query({ q: ".*" }))).total).toBe(0);
  });

  it("filters by category, payment method, inclusive date range and amount range", async () => {
    expect((await listExpenses(db, me, query({ category: transport }))).total).toBe(2);
    expect((await listExpenses(db, me, query({ method: "CREDIT_CARD" }))).rows[0]?.title).toBe("Dinner out");
    const dec = await listExpenses(db, me, query({ from: "2026-12-01", to: "2026-12-12" }));
    expect(dec.rows.map((r) => r.title).sort()).toEqual(["Dinner out", "Fuel (Shell)"]);
    // Reversed bounds are swapped rather than returning nothing.
    expect((await listExpenses(db, me, query({ from: "2026-12-12", to: "2026-12-01" }))).total).toBe(2);
    const mid = await listExpenses(db, me, query({ min: "4200", max: "6500" }));
    expect(mid.rows.map((r) => r.title).sort()).toEqual(["Dinner out", "Fuel (Shell)"]);
    expect(mid.totalMinor).toBe(1_070_000);
  });

  it("sorts and pages with stable ordering and clamps out-of-range pages", async () => {
    const titles = async (sort: ExpenseQuery["sort"]) => (await listExpenses(db, me, query({ sort }))).rows.map((r) => r.title);
    expect(await titles("newest")).toEqual(["Weekly groceries", "Fuel (Shell)", "Dinner out", "Bus pass"]);
    expect(await titles("oldest")).toEqual(["Bus pass", "Dinner out", "Fuel (Shell)", "Weekly groceries"]);
    expect(await titles("highest")).toEqual(["Weekly groceries", "Fuel (Shell)", "Dinner out", "Bus pass"]);
    expect(await titles("lowest")).toEqual(["Bus pass", "Dinner out", "Fuel (Shell)", "Weekly groceries"]);
    expect(await titles("title")).toEqual(["Bus pass", "Dinner out", "Fuel (Shell)", "Weekly groceries"]);

    const page2 = await listExpenses(db, me, query({ size: 10, page: 1 }));
    expect(page2.pageCount).toBe(1);
    const far = await listExpenses(db, me, query({ page: 99 }));
    expect(far.page).toBe(1);
    expect(far.rows).toHaveLength(4);
  });

  it("pages through larger sets without repeats or gaps", async () => {
    for (let i = 0; i < 23; i++) await add(me, { title: `Same day ${i}`, amount: "10", date: "2026-10-05" });
    const seen = new Set<string>();
    for (let page = 1; page <= 3; page++) {
      const list = await listExpenses(db, me, query({ size: 10, page }));
      expect(list.pageCount).toBe(3);
      list.rows.forEach((r) => seen.add(r.id));
    }
    expect(seen.size).toBe(27);
  });

  it("drops malformed URL parameters instead of failing", () => {
    expect(
      parseExpenseQuery({ q: " rice ", category: "not-an-id", method: "GOLD", from: "2026-02-30", min: "abc", sort: "x", page: "-1", size: "7" }),
    ).toEqual({ ...EMPTY_EXPENSE_QUERY, q: "rice" });
  });
});

describe("receipts", () => {
  const file = (bytes: Uint8Array, name: string, type: string) => new File([bytes as BlobPart], name, { type });

  it("stores a validated receipt under a generated name in the user's folder", async () => {
    const id = await add(me, {}, file(PNG, "../../my receipt?.png", "image/png"));
    const saved = await db.expense.findUniqueOrThrow({ where: { id } });
    expect(saved.receiptMime).toBe("image/png");
    expect(saved.receiptName).toBe("my receipt.png");
    expect(saved.receiptPath).toMatch(new RegExp(`^${me}/[a-f0-9]{32}\\.png$`));
    expect(existsSync(resolveReceiptPath(saved.receiptPath!, me))).toBe(true);
  });

  it("checks the file contents, not the claimed type", async () => {
    const fake = file(new TextEncoder().encode("<script>alert(1)</script>"), "receipt.png", "image/png");
    const result = await createExpense(db, me, input(), TODAY, fake);
    expect(result).toEqual({ ok: false, fieldErrors: { receipt: "Attach a JPG, PNG, WebP or PDF file." } });
    expect(await db.expense.count()).toBe(0);
  });

  it("rejects files over 5 MB", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    const result = await createExpense(db, me, input(), TODAY, file(big, "big.png", "image/png"));
    expect(result).toEqual({ ok: false, fieldErrors: { receipt: "Receipts can be up to 5 MB." } });
  });

  it("replaces, removes and deletes receipt files along with the record", async () => {
    const id = await add(me, {}, file(PNG, "a.png", "image/png"));
    const first = (await db.expense.findUniqueOrThrow({ where: { id } })).receiptPath!;

    await updateExpense(db, me, id, input(), TODAY, { receiptFile: file(PDF, "b.pdf", "application/pdf") });
    const second = (await db.expense.findUniqueOrThrow({ where: { id } })).receiptPath!;
    expect(second).toMatch(/\.pdf$/);
    expect(existsSync(resolveReceiptPath(first, me))).toBe(false);
    expect(existsSync(resolveReceiptPath(second, me))).toBe(true);

    // An edit that doesn't touch the receipt keeps it.
    await updateExpense(db, me, id, input({ title: "Renamed" }), TODAY);
    expect((await db.expense.findUniqueOrThrow({ where: { id } })).receiptPath).toBe(second);

    await updateExpense(db, me, id, input(), TODAY, { removeReceipt: true });
    const cleared = await db.expense.findUniqueOrThrow({ where: { id } });
    expect(cleared.receiptPath).toBeNull();
    expect(existsSync(resolveReceiptPath(second, me))).toBe(false);

    await updateExpense(db, me, id, input(), TODAY, { receiptFile: file(PNG, "c.png", "image/png") });
    const third = (await db.expense.findUniqueOrThrow({ where: { id } })).receiptPath!;
    await deleteExpense(db, me, id);
    expect(existsSync(resolveReceiptPath(third, me))).toBe(false);
  });

  it("keeps the old receipt when an update fails validation", async () => {
    const id = await add(me, {}, file(PNG, "a.png", "image/png"));
    const before = (await db.expense.findUniqueOrThrow({ where: { id } })).receiptPath!;
    const result = await updateExpense(db, me, id, input({ amount: "-5" }), TODAY, { removeReceipt: true });
    expect(result.ok).toBe(false);
    expect(existsSync(resolveReceiptPath(before, me))).toBe(true);
  });

  it("refuses stored paths that escape the folder or belong to someone else", async () => {
    const own = `${me}/${"a".repeat(32)}.png`;
    expect(() => resolveReceiptPath(own, other)).toThrow();
    expect(() => resolveReceiptPath(`${me}/../${other}/${"a".repeat(32)}.png`, me)).toThrow();
    expect(() => resolveReceiptPath(`../${"a".repeat(32)}.png`, me)).toThrow();
    expect(() => resolveReceiptPath(`${me}/${"a".repeat(32)}.exe`, me)).toThrow();
    expect(resolveReceiptPath(own, me).startsWith(receiptRoot())).toBe(true);
  });
});
