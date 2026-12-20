import { expect, type Page, test } from "@playwright/test";
import { budgetAccount, signIn } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

async function addExpense(page: Page, title: string, amount: string, category: string) {
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Amount").fill(amount);
  await dialog.getByLabel("Category").selectOption({ label: category });
  await dialog.getByRole("button", { name: "Save expense" }).click();
  await expect(dialog).toBeHidden();
}

test("create a category budget, watch it fill up, pause, edit and delete it", async ({ page }, info) => {
  await signIn(page, budgetAccount(info.project.name).email);
  await page.goto("/budgets");
  await expect(page.getByRole("heading", { name: "No budgets yet" })).toBeVisible();

  // Create.
  await page.getByRole("button", { name: "New budget" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New budget" });
  await dialog.getByLabel("Name").fill("Groceries");
  await dialog.getByLabel("Limit").fill("5000");
  await dialog.locator("label", { hasText: "One category" }).click();
  await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Food" });
  await expect(dialog).toContainText("per month on Food");
  await dialog.getByRole("button", { name: "Create budget" }).click();

  // Lands on the new budget.
  await page.waitForURL(/\/budgets\/[a-f0-9]{24}$/);
  const budgetUrl = page.url();
  await expect(page.getByRole("heading", { level: 1, name: "Groceries" })).toBeVisible();
  await expect(page.getByText("Nothing counted yet")).toBeVisible();

  // 84% of the limit: a warning.
  await addExpense(page, "Weekly shop", "4200", "Food");
  await addExpense(page, "Train ticket", "900", "Transportation"); // other category: not counted
  const period = page.locator("section", { has: page.getByRole("heading", { name: "This period", exact: true }) });
  await expect(period).toContainText("84%");
  await expect(period).toContainText("Nearly used");
  const counted = page.locator("section", { has: page.getByRole("heading", { name: "Counted this period" }) });
  await expect(counted).toContainText("Weekly shop");
  await expect(counted).not.toContainText("Train ticket");

  // A second monthly Food budget over the same days is refused.
  await page.goto("/budgets");
  await page.getByRole("button", { name: "New budget" }).first().click();
  const dup = page.getByRole("dialog", { name: "New budget" });
  await dup.getByLabel("Name").fill("Food again");
  await dup.getByLabel("Limit").fill("100");
  await dup.locator("label", { hasText: "One category" }).click();
  await dup.getByLabel("Category", { exact: true }).selectOption({ label: "Food" });
  await dup.getByRole("button", { name: "Create budget" }).click();
  await expect(dup.getByRole("alert")).toContainText("already have a monthly budget for this category");
  await dup.getByRole("button", { name: "Cancel" }).click();

  // Over the limit.
  await addExpense(page, "Top-up shop", "1000", "Food");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Groceries" }) });
  await expect(card).toContainText("Exceeded");
  await expect(card).toContainText("200.00 over");
  await expect(page.getByRole("region", { name: "Budget status" })).toContainText("Over the limit1");

  // Pause, then resume.
  await page.getByRole("button", { name: "Actions for Groceries" }).click();
  await page.getByRole("menuitem", { name: "Pause" }).click();
  const others = page.locator("section", { has: page.getByRole("heading", { name: "Scheduled, paused and ended" }) });
  await expect(others).toContainText("Paused");
  await page.getByRole("button", { name: "Actions for Groceries" }).click();
  await page.getByRole("menuitem", { name: "Resume" }).click();
  await expect(card).toContainText("Exceeded");

  // Edit the limit from the budget's own page.
  await page.goto(budgetUrl);
  await page.getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit budget" });
  await expect(edit.getByLabel("Limit")).toHaveValue("5000.00");
  await edit.getByLabel("Limit").fill("10,400");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(period).toContainText("50%");
  await expect(period).toContainText("On track");

  // Delete, back to the list.
  await page.getByRole("button", { name: "Actions for Groceries" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete “Groceries”?" }).getByRole("button", { name: "Delete budget" }).click();
  await page.waitForURL((url) => url.pathname === "/budgets");
  await expect(page.getByRole("heading", { name: "No budgets yet" })).toBeVisible();
  // The signed-in area streams a loading state first, so the "not found" page arrives with status 200.
  await page.goto(budgetUrl);
  await expect(page.getByRole("heading", { name: "This page doesn’t exist" })).toBeVisible();
});
