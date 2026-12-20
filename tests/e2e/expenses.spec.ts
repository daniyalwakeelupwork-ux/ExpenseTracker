import { expect, test } from "@playwright/test";
import { accounts, e2eDb, ledgerAccount, PNG_BYTES, signIn } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

test("add, view, edit and delete an expense with a receipt", async ({ page, browser, playwright }, info) => {
  const account = ledgerAccount(info.project.name);
  await signIn(page, account.email);
  await page.goto("/expenses");
  await expect(page.getByRole("heading", { name: "No expenses yet" })).toBeVisible();

  // Add, with a receipt.
  await page.getByRole("main").getByRole("button", { name: "Add expense" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Title").fill("Taxi to airport");
  await dialog.getByLabel("Amount").fill("1800");
  await dialog.getByLabel("Category").selectOption({ label: "Transportation" });
  await dialog.getByLabel("Payment method").selectOption({ label: "Digital wallet" });
  await dialog.getByLabel("Receipt").setInputFiles({ name: "ride.png", mimeType: "image/png", buffer: PNG_BYTES });
  await expect(dialog.getByText("ride.png")).toBeVisible();
  await dialog.getByRole("button", { name: "Save expense" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Expense added" })).toBeVisible();

  const titleButton = page.getByRole("button", { name: /^Taxi to airport/ });
  await expect(titleButton).toBeVisible();
  await expect(page.getByRole("main")).toContainText("1,800.00");
  await expect(page.getByLabel("Has a receipt").locator("visible=true")).toHaveCount(1);

  // The receipt is served to its owner only.
  const db = e2eDb();
  const owner = await db.user.findUniqueOrThrow({ where: { email: account.email } });
  const saved = await db.expense.findFirstOrThrow({ where: { userId: owner.id } });
  await db.$disconnect();
  const url = `/api/receipts/${saved.id}`;

  const own = await page.request.get(url);
  expect(own.status()).toBe(200);
  expect(own.headers()["content-type"]).toBe("image/png");
  expect(own.headers()["x-content-type-options"]).toBe("nosniff");
  expect(own.headers()["content-security-policy"]).toContain("sandbox");
  expect(Buffer.from(await own.body()).equals(PNG_BYTES)).toBe(true);

  const someoneElse = await browser.newContext({ storageState: "tests/e2e/.auth/user.json" });
  expect((await someoneElse.request.get(`${info.project.use.baseURL}${url}`)).status()).toBe(404);
  await someoneElse.close();
  const anonymous = await playwright.request.newContext({ baseURL: info.project.use.baseURL });
  expect((await anonymous.get(url)).status()).toBe(401);
  await anonymous.dispose();

  // Edit: change the amount and remove the receipt.
  await titleButton.click();
  const edit = page.getByRole("dialog", { name: "Edit expense" });
  await expect(edit.getByLabel("Amount")).toHaveValue("1800.00");
  await expect(edit.getByRole("link", { name: "View" })).toHaveAttribute("href", url);
  await edit.getByLabel("Amount").fill("2,450.75");
  await edit.getByRole("button", { name: "Remove receipt" }).click();
  await expect(edit.getByText("Receipt will be removed")).toBeVisible();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Expense updated" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("2,450.75");
  await expect(page.getByLabel("Has a receipt").locator("visible=true")).toHaveCount(0);
  expect((await page.request.get(url)).status()).toBe(404);

  // Delete, after confirming.
  await page.getByRole("button", { name: "Actions for Taxi to airport" }).locator("visible=true").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this expense?" });
  await expect(confirm).toContainText("2,450.75");
  await confirm.getByRole("button", { name: "Delete expense" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Expense deleted" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No expenses yet" })).toBeVisible();
});

test("rejects receipts of the wrong type before uploading", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once");
  await signIn(page, accounts.filters.email);
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Receipt").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(dialog.getByRole("alert").filter({ hasText: "Attach a JPG, PNG, WebP or PDF file." })).toBeVisible();
  await dialog.getByRole("button", { name: "Remove selected file" }).click();
  await expect(dialog.getByText("JPG, PNG, WebP or PDF, up to 5 MB")).toBeVisible();
});

test("search, filter, sort and page through expenses", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once against its own data");
  await signIn(page, accounts.filters.email);

  const db = e2eDb();
  const user = await db.user.findUniqueOrThrow({ where: { email: accounts.filters.email } });
  const food = await db.category.findFirstOrThrow({ where: { isSystem: true, nameKey: "food" } });
  const transport = await db.category.findFirstOrThrow({ where: { isSystem: true, nameKey: "transportation" } });
  await db.expense.deleteMany({ where: { userId: user.id } });
  await db.expense.createMany({
    data: [
      ...Array.from({ length: 22 }, (_, i) => ({
        userId: user.id,
        title: `Groceries ${i + 1}`,
        amountMinor: 10_000 + i * 100,
        categoryId: food.id,
        date: new Date(Date.UTC(2026, 10, 1 + i)),
        paymentMethod: "CASH" as const,
      })),
      ...[5_000_00, 7_500_00, 6_000_00].map((amountMinor, i) => ({
        userId: user.id,
        title: `Taxi ride ${i + 1}`,
        amountMinor,
        categoryId: transport.id,
        date: new Date(Date.UTC(2026, 10, 25 + i)),
        paymentMethod: "DIGITAL_WALLET" as const,
        notes: i === 0 ? "Late night from the station" : null,
      })),
    ],
  });
  await db.$disconnect();

  await page.goto("/expenses");
  const main = page.getByRole("main");
  await expect(main.getByRole("status").filter({ hasText: "25 expenses" })).toBeVisible();
  const pager = page.getByRole("navigation", { name: "Pagination" });
  await expect(pager).toContainText("1–20 of 25");
  await pager.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pager).toContainText("21–25 of 25");

  // Search resets to page 1 and also looks in notes.
  await page.getByRole("searchbox", { name: "Search expenses" }).fill("station");
  await expect(page).toHaveURL(/q=station/);
  await expect(page).not.toHaveURL(/page=/);
  await expect(main.getByRole("status").filter({ hasText: "1 expense matches" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search expenses" }).fill("");
  await expect(main.getByRole("status").filter({ hasText: "25 expenses" })).toBeVisible();

  // Filter by category and sort by amount.
  await page.getByRole("button", { name: "Filters" }).click();
  await page.locator("#expense-filters").getByLabel("Category").selectOption({ label: "Transportation" });
  await expect(page).toHaveURL(new RegExp(`category=${transport.id}`));
  await expect(main.getByRole("status").filter({ hasText: "3 expenses match" })).toBeVisible();
  await expect(main).toContainText("18,500.00"); // total of the filtered set
  await page.getByLabel("Sort by").selectOption({ label: "Highest amount" });
  await expect(page).toHaveURL(/sort=highest/);
  await expect(page.getByRole("table").getByRole("row").nth(1)).toContainText("Taxi ride 2");

  // Filters survive a reload because they live in the URL.
  await page.reload();
  await expect(main.getByRole("status").filter({ hasText: "3 expenses match" })).toBeVisible();

  // Removing the chip clears that filter.
  await page.getByRole("list", { name: "Active filters" }).getByRole("button", { name: /Transportation/ }).click();
  await expect(main.getByRole("status").filter({ hasText: "25 expenses" })).toBeVisible();

  // No results, then clear everything.
  await page.getByRole("searchbox", { name: "Search expenses" }).fill("no such thing");
  await expect(page.getByRole("heading", { name: "No expenses match" })).toBeVisible();
  await page.getByRole("button", { name: "Clear search and filters" }).click();
  await expect(main.getByRole("status").filter({ hasText: "25 expenses" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search expenses" })).toHaveValue("");
});
