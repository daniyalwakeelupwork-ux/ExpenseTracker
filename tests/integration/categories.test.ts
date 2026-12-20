import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseDateOnly } from "@/lib/dates";
import { MAX_CATEGORIES_PER_USER } from "@/lib/validation/category";
import {
  createCategory,
  deleteCategory,
  ensureDefaultCategories,
  listCategoriesForUser,
  listCategoriesWithUsage,
  updateCategory,
} from "@/server/categories";
import { createExpense } from "@/server/expenses";
import { db, resetDatabase } from "./helpers";

const TODAY = parseDateOnly("2026-12-13")!;
let me: string;
let other: string;
let food: string;

async function makeCategory(userId: string, name: string) {
  const result = await createCategory(db, userId, { name, color: "#0f766e" });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.categoryId;
}

async function addExpense(userId: string, categoryId: string, amount = "100") {
  const r = await createExpense(
    db,
    userId,
    { title: "Thing", amount, categoryId, date: "2026-12-01", paymentMethod: "CASH", notes: "" },
    TODAY,
  );
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.expenseId;
}

beforeEach(async () => {
  await resetDatabase();
  await ensureDefaultCategories(db);
  me = (await db.user.create({ data: { name: "Me", email: "me@example.com", passwordHash: "x" } })).id;
  other = (await db.user.create({ data: { name: "Other", email: "other@example.com", passwordHash: "x" } })).id;
  food = (await listCategoriesForUser(db, me)).find((c) => c.name === "Food")!.id;
});
afterAll(() => db.$disconnect());

describe("default categories", () => {
  it("provides the 11 shared categories once, with Other last", async () => {
    await ensureDefaultCategories(db);
    const names = (await listCategoriesForUser(db, me)).map((c) => c.name);
    expect(names).toHaveLength(11);
    expect(names.at(-1)).toBe("Other");
    expect(names).toEqual(expect.arrayContaining(["Food", "Personal Care", "Travel", "Healthcare"]));
  });
});

describe("creating categories", () => {
  it("creates a private category visible only to its owner", async () => {
    const id = await makeCategory(me, "  Pet   care ");
    const mine = await listCategoriesForUser(db, me);
    expect(mine.find((c) => c.id === id)).toMatchObject({ name: "Pet care", isSystem: false });
    expect((await listCategoriesForUser(db, other)).some((c) => c.id === id)).toBe(false);
  });

  it("rejects duplicates case-insensitively, including shared names", async () => {
    await makeCategory(me, "Pets");
    expect(await createCategory(db, me, { name: "PETS", color: "#0f766e" })).toMatchObject({
      ok: false,
      fieldErrors: { name: "You already have a category with this name" },
    });
    expect(await createCategory(db, me, { name: "food", color: "#0f766e" })).toMatchObject({
      ok: false,
      fieldErrors: { name: "There’s already a shared category with this name" },
    });
    // Another user may use the same name.
    await expect(makeCategory(other, "Pets")).resolves.toBeTruthy();
  });

  it("validates name and colour", async () => {
    const result = await createCategory(db, me, { name: "<script>", color: "red" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.fieldErrors).sort()).toEqual(["color", "name"]);
  });

  it(`limits each user to ${MAX_CATEGORIES_PER_USER} categories`, async () => {
    await db.category.createMany({
      data: Array.from({ length: MAX_CATEGORIES_PER_USER }, (_, i) => ({ name: `C${i}`, nameKey: `c${i}`, userId: me })),
    });
    expect(await createCategory(db, me, { name: "One more", color: "#0f766e" })).toMatchObject({ ok: false });
  });
});

describe("changing categories", () => {
  it("never lets a user rename or delete shared categories", async () => {
    expect(await updateCategory(db, me, food, { name: "Snacks", color: "#0f766e" })).toMatchObject({ ok: false, notFound: true });
    expect(await deleteCategory(db, me, food)).toMatchObject({ ok: false, notFound: true });
    expect((await db.category.findUniqueOrThrow({ where: { id: food } })).name).toBe("Food");
  });

  it("never lets a user change another user's category", async () => {
    const theirs = await makeCategory(other, "Hobbies");
    expect(await updateCategory(db, me, theirs, { name: "Mine now", color: "#0f766e" })).toMatchObject({ notFound: true });
    expect(await deleteCategory(db, me, theirs)).toMatchObject({ notFound: true });
    expect(await db.category.count({ where: { id: theirs } })).toBe(1);
  });

  it("renames and recolours the owner's category", async () => {
    const id = await makeCategory(me, "Pets");
    await makeCategory(me, "Gifts");
    expect(await updateCategory(db, me, id, { name: "Gifts", color: "#0f766e" })).toMatchObject({ ok: false });
    expect(await updateCategory(db, me, id, { name: "pets", color: "#be185d" })).toEqual({ ok: true, categoryId: id });
    expect(await db.category.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: "pets", nameKey: "pets", color: "#be185d" });
  });

  it("moves a deleted category's expenses to Other", async () => {
    const id = await makeCategory(me, "Pets");
    await addExpense(me, id, "100");
    await addExpense(me, id, "250");
    expect(await deleteCategory(db, me, id)).toEqual({ ok: true, movedExpenses: 2 });
    const other = (await listCategoriesForUser(db, me)).find((c) => c.name === "Other")!.id;
    expect(await db.expense.count({ where: { userId: me, categoryId: other } })).toBe(2);
    expect(await db.category.count({ where: { id } })).toBe(0);
  });

  it("refuses to delete a category a budget depends on", async () => {
    const id = await makeCategory(me, "Pets");
    await db.budget.create({
      data: { userId: me, name: "Pet budget", amountMinor: 10_000, scope: "CATEGORY", categoryId: id, period: "MONTHLY", startDate: TODAY },
    });
    const result = await deleteCategory(db, me, id);
    expect(result).toMatchObject({ ok: false });
    expect(await db.category.count({ where: { id } })).toBe(1);
  });
});

describe("usage summary", () => {
  it("counts only the user's own spending per category", async () => {
    const pets = await makeCategory(me, "Pets");
    await addExpense(me, pets, "100");
    await addExpense(me, food, "50.25");
    await addExpense(other, food, "9999");
    const usage = await listCategoriesWithUsage(db, me);
    expect(usage.find((c) => c.id === pets)).toMatchObject({ expenseCount: 1, totalMinor: 10_000 });
    expect(usage.find((c) => c.id === food)).toMatchObject({ expenseCount: 1, totalMinor: 5_025 });
  });
});
