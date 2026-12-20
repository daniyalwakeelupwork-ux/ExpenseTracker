import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { PaymentMethod } from "@prisma/client";
import { parseDateOnly } from "@/lib/dates";
import { parseReportFilters, type ReportFilters } from "@/lib/report-query";
import { ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { buildReportCsv, buildReportPdf, exportFileName } from "@/server/report-export";
import { getReport } from "@/server/reports";
import { db, resetDatabase } from "./helpers";

const d = (s: string) => parseDateOnly(s)!;
const TODAY = d("2026-12-13");
const plain = (s: string) => s.replace(/ /g, " ");

let me: string;
let other: string;
let food: string;
let transport: string;
let othersCategory: string;

async function expense(userId: string, date: string, amountMinor: number, categoryId: string, paymentMethod: PaymentMethod, title = "Spend") {
  await db.expense.create({ data: { userId, date: d(date), amountMinor, categoryId, paymentMethod, title } });
}

const filters = (params: Record<string, string> = {}): ReportFilters =>
  parseReportFilters({ range: "custom", from: "2026-10-01", to: "2026-12-13", ...params }, TODAY);

const meta = () => ({
  userName: "Me",
  userEmail: "me@example.com",
  currency: "PKR",
  generatedAt: new Date("2026-12-13T10:00:00Z"),
  timeZone: "Asia/Karachi",
});

beforeEach(async () => {
  await resetDatabase();
  await ensureDefaultCategories(db);
  me = (await db.user.create({ data: { name: "Me", email: "me@example.com", passwordHash: "x" } })).id;
  other = (await db.user.create({ data: { name: "Other", email: "other@example.com", passwordHash: "x" } })).id;
  const cats = await listCategoriesForUser(db, me);
  food = cats.find((c) => c.name === "Food")!.id;
  transport = cats.find((c) => c.name === "Transportation")!.id;
  othersCategory = (await db.category.create({ data: { name: "Secret hobby", nameKey: "secret hobby", userId: other } })).id;

  await expense(me, "2026-10-05", 100_00, food, "CASH", "Lunch");
  await expense(me, "2026-10-20", 250_00, transport, "DEBIT_CARD", "Taxi");
  // November has no expenses at all.
  await expense(me, "2026-12-01", 1_000_00, food, "BANK_TRANSFER", "Groceries");
  await expense(me, "2026-12-13", 50_00, food, "CASH", "Tea");
  // Just outside the range on both sides.
  await expense(me, "2026-09-30", 9_999_00, food, "CASH", "Too early");
  await expense(me, "2026-12-14", 9_999_00, food, "CASH", "Too late");
  // Someone else's spending in the same period, in both a shared and a private category.
  await expense(other, "2026-12-02", 7_777_00, food, "CASH", "Not mine");
  await expense(other, "2026-12-03", 8_888_00, othersCategory, "CASH", "Also not mine");
});
afterAll(() => db.$disconnect());

describe("getReport", () => {
  it("summarises only the user's own expenses within the inclusive date range", async () => {
    const r = await getReport(db, me, filters());
    expect(r.summary).toEqual({ totalMinor: 1_400_00, count: 4, averageMinor: 350_00, days: 74, perDayMinor: Math.round(1_400_00 / 74) });
    expect(r.highest).toMatchObject({ title: "Groceries", amountMinor: 1_000_00, date: "2026-12-01", category: { name: "Food" } });
    expect(r.lowest).toMatchObject({ title: "Tea", amountMinor: 50_00, date: "2026-12-13" });
    expect(r.transactions.map((t) => t.title)).toEqual(["Tea", "Groceries", "Taxi", "Lunch"]);
    expect(r.categoryName).toBeNull();
  });

  it("breaks the total down by category, payment method and every month in range", async () => {
    const r = await getReport(db, me, filters());
    expect(r.byCategory.map((c) => [c.name, c.totalMinor, c.count])).toEqual([
      ["Food", 1_150_00, 3],
      ["Transportation", 250_00, 1],
    ]);
    expect(r.byMethod.map((m) => [m.label, m.totalMinor, m.count])).toEqual([
      ["Bank transfer", 1_000_00, 1],
      ["Debit card", 250_00, 1],
      ["Cash", 150_00, 2],
    ]);
    expect(r.monthly).toEqual([
      { month: "2026-10", totalMinor: 350_00, count: 2 },
      { month: "2026-11", totalMinor: 0, count: 0 },
      { month: "2026-12", totalMinor: 1_050_00, count: 2 },
    ]);
  });

  it("applies category and payment method filters to every figure", async () => {
    const r = await getReport(db, me, filters({ category: food, method: "CASH" }));
    expect(r.categoryName).toBe("Food");
    expect(r.summary).toMatchObject({ totalMinor: 150_00, count: 2, averageMinor: 75_00 });
    expect(r.byCategory).toHaveLength(1);
    expect(r.byMethod.map((m) => m.method)).toEqual(["CASH"]);
    expect(r.monthly.map((m) => m.totalMinor)).toEqual([100_00, 0, 50_00]);
  });

  it("ignores another user's private category instead of revealing anything about it", async () => {
    const r = await getReport(db, me, filters({ category: othersCategory }));
    expect(r.categoryName).toBeNull();
    expect(r.summary.totalMinor).toBe(1_400_00);
    expect(JSON.stringify(r)).not.toContain("Secret hobby");

    const theirs = await getReport(db, other, filters({ category: othersCategory }));
    expect(theirs.categoryName).toBe("Secret hobby");
    expect(theirs.summary).toMatchObject({ totalMinor: 8_888_00, count: 1 });
  });

  it("returns empty but well-formed results when nothing matches", async () => {
    const r = await getReport(db, me, filters({ from: "2025-01-01", to: "2025-02-15" }));
    expect(r.summary).toMatchObject({ totalMinor: 0, count: 0, averageMinor: 0, days: 46, perDayMinor: 0 });
    expect(r.highest).toBeNull();
    expect(r.lowest).toBeNull();
    expect(r.byCategory).toEqual([]);
    expect(r.monthly.map((m) => m.month)).toEqual(["2025-01", "2025-02"]);
  });

  it("limits the transaction list without changing the totals", async () => {
    const r = await getReport(db, me, filters(), { transactions: 2 });
    expect(r.transactions).toHaveLength(2);
    expect(r.summary.count).toBe(4);
  });
});

describe("report exports", () => {
  it("builds a CSV with a header block, one row per expense and a total", async () => {
    await expense(me, "2026-11-11", 12_34, food, "CASH", '=HYPERLINK("http://evil")');
    const r = await getReport(db, me, filters({ category: food }));
    const csv = plain(buildReportCsv(r, meta()));
    const lines = csv.replace(/^﻿/, "").split("\r\n");
    expect(lines[0]).toBe("EXPENSE TRACKER expense report");
    expect(csv).toContain("Period,1 October 2026 to 13 December 2026");
    expect(csv).toContain("Filters,Category: Food · All payment methods");
    expect(csv).toContain("Prepared for,Me <me@example.com>");
    expect(csv).toContain('Total,"Rs 1,162.34"');
    expect(csv).toContain("Date,Title,Category,Payment method,Amount (PKR),Notes");
    expect(csv).toContain("2026-12-01,Groceries,Food,Bank transfer,1000.00,");
    // Formula injection is neutralised.
    expect(csv).toContain(`2026-11-11,"'=HYPERLINK(""http://evil"")",Food,Cash,12.34,`);
    expect(lines.at(-2)).toBe(",Total,,,1162.34,");
    expect(csv).not.toContain("Not mine");
    expect(csv).not.toContain("Taxi");
    expect(exportFileName(r, "csv")).toBe("expense-tracker-report-2026-10-01-to-2026-12-13.csv");
  });

  it("builds a valid multi-page PDF for a long report", async () => {
    await db.expense.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({
        userId: me,
        date: d("2026-11-15"),
        amountMinor: 100 + i,
        categoryId: food,
        paymentMethod: "CASH" as const,
        title: `Item ${i} “quoted” – چائے`,
      })),
    });
    const r = await getReport(db, me, filters(), { transactions: 10_000 });
    const pdf = buildReportPdf(r, meta());
    const text = Buffer.from(pdf).toString("latin1");
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    const pages = text.match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(pages).toBeGreaterThanOrEqual(3);
  });

  it("builds a PDF for an empty report", async () => {
    const r = await getReport(db, me, filters({ from: "2025-01-01", to: "2025-01-31" }));
    const text = Buffer.from(buildReportPdf(r, meta())).toString("latin1");
    expect(text.startsWith("%PDF-")).toBe(true);
  });
});
