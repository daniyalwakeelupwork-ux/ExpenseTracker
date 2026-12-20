import { expect, test, type Page } from "@playwright/test";
import { accounts, adminTarget, E2E_PASSWORD, signIn } from "./fixtures";

test.describe("as a consumer", () => {
  test("the admin area is out of reach", async ({ page }) => {
    // Default storage state: the shared consumer account.
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);
  });
});

test.describe("as an administrator", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  async function openUser(page: Page, email: string) {
    await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
    const table = page.getByRole("table", { name: "Accounts" });
    await expect(table.locator("tbody tr")).toHaveCount(1);
    await table.getByRole("link", { name: new RegExp(email.replace(/[.+]/g, "\\$&")) }).click();
    await page.waitForURL(/\/admin\/users\/[a-f0-9]{24}$/);
  }

  test("manage accounts, roles and shared categories, with everything audited", async ({ page, browser }) => {
    const project = test.info().project.name;
    const target = adminTarget(project);
    await signIn(page, accounts.admin.email);

    // Overview with real counts.
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await expect(page.getByRole("region", { name: "Accounts" })).toContainText("Total users");
    await expect(page.getByRole("region", { name: "Data" })).toContainText("Transactions");

    // Search finds exactly the target account.
    await openUser(page, target.email);
    await expect(page.getByRole("heading", { name: target.name, level: 1 })).toBeVisible();

    // Ban, with a reason and a confirmation.
    await page.getByRole("button", { name: "Ban account" }).click();
    const banDialog = page.getByRole("dialog", { name: `Ban ${target.name}?` });
    await banDialog.getByLabel("Reason").fill("Testing the ban flow");
    await banDialog.getByRole("button", { name: "Ban account" }).click();
    await expect(banDialog).toBeHidden();
    await expect(page.getByText("Account is banned")).toBeVisible();
    const history = page.getByRole("list", { name: "Account history" });
    await expect(history).toContainText("Banned a user");
    await expect(history).toContainText("Reason: Testing the ban flow");

    // The banned person can't sign in.
    const other = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const theirPage = await other.newPage();
    await theirPage.goto("/login");
    await theirPage.getByLabel("Email address").fill(target.email);
    await theirPage.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await theirPage.getByRole("button", { name: "Sign in" }).click();
    await expect(theirPage.getByText(/This account has been suspended/)).toBeVisible();
    await other.close();

    // Unban.
    await page.getByRole("button", { name: "Unban account" }).click();
    await page.getByRole("dialog", { name: `Unban ${target.name}?` }).getByRole("button", { name: "Unban account" }).click();
    await expect(page.getByText("Account is active")).toBeVisible();

    // Promote, then demote again.
    await page.getByRole("button", { name: "Make administrator" }).click();
    await page.getByRole("dialog", { name: `Make ${target.name} an administrator?` }).getByRole("button", { name: "Make administrator" }).click();
    await expect(page.getByRole("button", { name: "Make consumer" })).toBeVisible();
    await page.getByRole("button", { name: "Make consumer" }).click();
    await page.getByRole("dialog", { name: `Make ${target.name} a consumer?` }).getByRole("button", { name: "Make consumer" }).click();
    await expect(page.getByRole("button", { name: "Make administrator" })).toBeVisible();
    await expect(history).toContainText("Role: Administrator → Consumer");

    // Your own account can't be banned or demoted from here.
    await openUser(page, accounts.admin.email);
    await expect(page.getByText("This is your own account.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Ban account" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Make consumer" })).toBeDisabled();

    // Shared categories: create, rename, delete. "Other" can only be recoloured.
    const name = `Pets ${project}`;
    await page.goto("/admin/categories");
    await page.getByRole("button", { name: "New shared category" }).click();
    let dialog = page.getByRole("dialog", { name: "New category" });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByRole("button", { name: "Create category" }).click();
    await expect(dialog).toBeHidden();
    const list = page.getByRole("list", { name: "Shared categories" });
    await expect(list.getByRole("listitem").filter({ hasText: name })).toContainText("Not used yet");

    await page.getByRole("button", { name: `Actions for ${name}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    dialog = page.getByRole("dialog", { name: "Edit category" });
    await dialog.getByLabel("Name").fill(`${name} and animals`);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: `Actions for ${name} and animals` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog", { name: `Delete “${name} and animals”?` }).getByRole("button", { name: "Delete category" }).click();
    await expect(list.getByRole("listitem").filter({ hasText: `${name} and animals` })).toHaveCount(0);

    await page.getByRole("button", { name: "Actions for Other" }).click();
    await expect(page.getByRole("menuitem", { name: "Change colour" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // The audit log has the actor, target and details.
    await page.goto("/admin/audit?action=CATEGORY_UPDATED");
    const rows = page.getByRole("table", { name: /Audit log entries/ }).locator("tbody tr");
    await expect(rows.filter({ hasText: `${name} and animals` }).first()).toBeVisible();
    await page.goto("/admin/audit?action=USER_BANNED");
    await expect(rows.filter({ hasText: target.email }).first()).toContainText(accounts.admin.email);
  });
});
