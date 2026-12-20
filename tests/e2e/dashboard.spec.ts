import { expect, test } from "@playwright/test";

test("quick add from the top bar records an expense and updates the dashboard", async ({ page }, info) => {
  const title = `Groceries ${info.project.name} ${Date.now()}`;
  await page.goto("/dashboard");

  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Amount").fill("1,234.50");
  await dialog.getByLabel("Category").selectOption({ label: "Food" });
  await dialog.getByLabel("Payment method").selectOption({ label: "Debit card" });
  await dialog.getByRole("button", { name: "Save expense" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Expense added" })).toBeVisible();
  const recent = page.locator("section", { has: page.getByRole("heading", { name: "Recent transactions" }) });
  await expect(recent.getByText(title)).toBeVisible();
  await expect(recent).toContainText("1,234.50");
  await expect(page.getByRole("list", { name: /Spending by category/ })).toContainText("Food");
  await expect(page.getByRole("list", { name: /Spending by payment method/ })).toContainText("Debit card");
});

test("quick add validates input before saving", async ({ page }) => {
  await page.goto("/dashboard");
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Amount").fill("12.345");
  await dialog.getByRole("button", { name: "Save expense" }).click();
  const errors = dialog.getByRole("alert");
  await expect(errors.filter({ hasText: "Enter a title" })).toBeVisible();
  await expect(errors.filter({ hasText: "Enter an amount like 1250 or 1,250.50" })).toBeVisible();
  await expect(errors.filter({ hasText: "Choose a category" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the trend chart can be read as a table", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once");
  await page.goto("/dashboard");
  // Make sure there is at least one expense so the chart renders.
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Title").fill("Chart check");
  await dialog.getByLabel("Amount").fill("100");
  await dialog.getByLabel("Category").selectOption({ label: "Utilities" });
  await dialog.getByRole("button", { name: "Save expense" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("group", { name: "Display as" }).getByRole("button", { name: "Table" }).click();
  const table = page.getByRole("table", { name: "Monthly spending" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(7); // header + 6 months
});
