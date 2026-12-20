import { expect, type Page, test } from "@playwright/test";
import { E2E_PASSWORD, notifyAccount, signIn } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

async function addExpense(page: Page, title: string, amount: string) {
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const dialog = page.getByRole("dialog", { name: "Add an expense" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Amount").fill(amount);
  await dialog.getByLabel("Category").selectOption({ label: "Food" });
  await dialog.getByRole("button", { name: "Save expense" }).click();
  await expect(dialog).toBeHidden();
}

const bell = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^Notifications/ });

test("budget alerts appear, stay accurate when spending changes, and can be marked read", async ({ page }) => {
  await signIn(page, notifyAccount(test.info().project.name).email);
  await expect(bell(page)).toHaveAccessibleName("Notifications");

  // A Food budget of 1,000 for this month.
  await page.goto("/budgets");
  await page.getByRole("button", { name: "New budget" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New budget" });
  await dialog.getByLabel("Name").fill("Food watch");
  await dialog.getByLabel("Limit").fill("1000");
  await dialog.locator("label", { hasText: "One category" }).click();
  await dialog.getByLabel("Category", { exact: true }).selectOption({ label: "Food" });
  await dialog.getByRole("button", { name: "Create budget" }).click();
  await page.waitForURL(/\/budgets\/[a-f0-9]{24}$/);
  const budgetPath = new URL(page.url()).pathname;

  // 85%: a warning, plus the first-expense milestone.
  await addExpense(page, "Market run", "850");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 2 unread");

  await page.goto("/notifications");
  const warning = page.getByRole("listitem").filter({ hasText: "“Food watch” is nearly used" });
  await expect(warning).toContainText("Unread");
  await expect(warning).toContainText("80% of the");
  await expect(page.getByRole("listitem").filter({ hasText: "Your first expense is recorded" })).toBeVisible();
  await expect(page.getByText("email and push notifications aren’t set up")).toBeVisible();

  // Mark the milestone read; the unread filter then shows only the warning.
  await page.getByRole("button", { name: /^Mark as read.*Your first expense is recorded/ }).click();
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
  await page.getByRole("navigation", { name: "Filter notifications" }).getByRole("link", { name: /Unread/ }).click();
  await expect(page).toHaveURL(/show=unread/);
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);

  // "View budget" opens the budget and marks the alert read.
  await warning.getByRole("button", { name: "View budget" }).click();
  await page.waitForURL((url) => url.pathname === budgetPath);
  await expect(bell(page)).toHaveAccessibleName("Notifications");

  // Deleting the expense takes spending back under 80%: the warning is withdrawn.
  await page.goto("/expenses");
  await page.getByRole("button", { name: "Actions for Market run" }).locator("visible=true").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete this expense?" }).getByRole("button", { name: "Delete expense" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Expense deleted" })).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "“Food watch” is nearly used" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your first expense is recorded" })).toBeVisible();

  // Going straight over the limit: one "over budget" alert, then mark everything read.
  await addExpense(page, "Big shop", "1200");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "“Food watch” is over budget" })).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("status").filter({ hasText: "All caught up" })).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await page.goto("/notifications?show=unread");
  await expect(page.getByRole("heading", { name: "You’re all caught up" })).toBeVisible();
});

test("new accounts get a welcome notice", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once");
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Welcome Tester");
  await page.getByLabel("Email address").fill(`e2e.welcome.${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByLabel("Confirm password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: /Create account/ }).click();
  await page.waitForURL((url) => url.pathname === "/dashboard");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");
  await bell(page).click();
  await expect(page.getByRole("heading", { name: "Welcome to EXPENSE TRACKER" })).toBeVisible();
});
