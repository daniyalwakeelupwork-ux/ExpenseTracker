import { expect, test as setup } from "@playwright/test";
import { accounts, E2E_PASSWORD } from "./fixtures";

setup("sign in the shared test user", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(accounts.main.email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.context().storageState({ path: "tests/e2e/.auth/user.json" });
});
