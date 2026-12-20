import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { accounts, e2eDb, reportAccount, signIn } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

const RANGE = "/reports?range=custom&from=2026-01-01&to=2026-03-31";
const nbsp = (s: string) => s.replace(/ /g, " ");

/** Three expenses for this project's account, plus one for a neighbour in the same period. */
async function seed(email: string, project: string) {
  const db = e2eDb();
  try {
    const me = await db.user.findUniqueOrThrow({ where: { email } });
    const neighbour = await db.user.findUniqueOrThrow({ where: { email: accounts.reportOther.email } });
    const cat = async (name: string) => (await db.category.findFirstOrThrow({ where: { isSystem: true, name } })).id;
    const [food, transport] = [await cat("Food"), await cat("Transportation")];
    await db.expense.deleteMany({ where: { userId: me.id } });
    const at = (s: string) => new Date(`${s}T00:00:00Z`);
    await db.expense.createMany({
      data: [
        { userId: me.id, title: "Bread and milk", amountMinor: 1_200_00, categoryId: food, paymentMethod: "CASH", date: at("2026-01-10") },
        { userId: me.id, title: "Train tickets", amountMinor: 3_500_50, categoryId: transport, paymentMethod: "DEBIT_CARD", date: at("2026-02-14") },
        { userId: me.id, title: "Monthly groceries", amountMinor: 8_000_00, categoryId: food, paymentMethod: "BANK_TRANSFER", date: at("2026-03-03") },
        { userId: neighbour.id, title: `Neighbour purchase ${project}`, amountMinor: 99_999_00, categoryId: food, paymentMethod: "CASH", date: at("2026-02-01") },
      ],
    });
  } finally {
    await db.$disconnect();
  }
}

test("reports summarise, filter and export only the user's own spending", async ({ page }) => {
  const project = test.info().project.name;
  const { email } = reportAccount(project);
  await signIn(page, email);
  await page.goto("/reports"); // creates the shared categories on first use
  await seed(email, project);

  await page.goto(RANGE);
  await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible();
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText(nbsp("Rs 12,700.50"));
  await expect(summary).toContainText("3");
  await expect(summary).toContainText("Across 90 days");
  await expect(page.getByText("Showing 1 January 2026 – 31 March 2026 for all categories, all payment methods.")).toBeVisible();

  const main = page.getByRole("main");
  await expect(main.getByText("Monthly groceries").first()).toBeVisible();
  await expect(main).not.toContainText("Neighbour purchase");
  await expect(page.getByRole("list", { name: "Spending by category" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("table", { name: "Transactions in this report" }).locator("tbody tr")).toHaveCount(3);

  // Filter by payment method: every figure follows.
  await page.getByLabel("Payment method", { exact: true }).selectOption({ label: "Cash" });
  await page.waitForURL(/method=CASH/);
  await expect(summary).toContainText(nbsp("Rs 1,200.00"));
  await expect(page.getByRole("table", { name: "Transactions in this report" }).locator("tbody tr")).toHaveCount(1);

  // Exports follow the same filters.
  const [csvDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download CSV" }).click()]);
  expect(csvDownload.suggestedFilename()).toBe("expense-tracker-report-2026-01-01-to-2026-03-31.csv");
  const csv = readFileSync((await csvDownload.path())!, "utf8");
  expect(csv).toContain("Filters,All categories · Payment method: Cash");
  expect(csv).toContain("2026-01-10,Bread and milk,Food,Cash,1200.00,");
  expect(csv).not.toContain("Monthly groceries");
  expect(csv).not.toContain("Neighbour purchase");

  const [pdfDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download PDF" }).click()]);
  expect(pdfDownload.suggestedFilename()).toBe("expense-tracker-report-2026-01-01-to-2026-03-31.pdf");
  expect(readFileSync((await pdfDownload.path())!).subarray(0, 5).toString("latin1")).toBe("%PDF-");

  // Choose a custom range through the form.
  await page.getByLabel("Payment method", { exact: true }).selectOption({ label: "All payment methods" });
  await page.waitForURL((url) => !url.search.includes("method="));
  await page.getByLabel("Date range", { exact: true }).selectOption({ label: "Custom range" });
  await page.getByLabel("From", { exact: true }).fill("2026-02-01");
  await page.getByLabel("To", { exact: true }).fill("2026-02-28");
  await page.getByRole("button", { name: "Apply range" }).click();
  await page.waitForURL(/from=2026-02-01&to=2026-02-28/);
  await expect(summary).toContainText(nbsp("Rs 3,500.50"));
  await expect(page.getByText("Only one expense matches, so it is both the highest and the lowest.")).toBeVisible();

  // The export endpoint rejects unknown formats and never lets responses be cached.
  expect((await page.request.get("/api/reports/export?format=xlsx")).status()).toBe(400);
  const res = await page.request.get("/api/reports/export?format=csv&range=this_month");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(res.headers()["cache-control"]).toContain("no-store");

  // An empty period explains itself rather than showing zeros as charts.
  await page.goto("/reports?range=custom&from=2025-01-01&to=2025-01-31");
  await expect(page.getByText("No spending to plot")).toBeVisible();
  await expect(page.getByText("No expenses match", { exact: true })).toBeVisible();
});

test("report exports require a signed-in user", async ({ playwright }) => {
  const anonymous = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
  const res = await anonymous.get("/api/reports/export?format=csv");
  expect(res.status()).toBe(401);
  expect(await res.text()).not.toContain("EXPENSE TRACKER expense report");
  await anonymous.dispose();
});
