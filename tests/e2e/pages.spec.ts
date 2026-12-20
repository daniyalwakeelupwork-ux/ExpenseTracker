import { expect, test, type Page } from "@playwright/test";
import { accounts, E2E_PASSWORD } from "./fixtures";

const publicPages = [
  { path: "/", heading: /Know where your money goes/ },
  { path: "/login", heading: "Welcome back" },
  { path: "/register", heading: "Create your account" },
];

const appPages = [
  { path: "/dashboard", heading: "Welcome, Ayesha" },
  { path: "/expenses", heading: "Expenses" },
  { path: "/categories", heading: "Categories" },
  { path: "/budgets", heading: "Budgets" },
  { path: "/reports", heading: "Reports" },
  { path: "/notifications", heading: "Notifications" },
  { path: "/settings", heading: "Settings" },
  { path: "/design-system", heading: "Design system" },
];

function trackConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function checkPage(page: Page, path: string, heading: string | RegExp) {
  const errors = trackConsoleErrors(page);
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
}

test.describe("public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const { path, heading } of publicPages) {
    test(`${path} renders without errors or horizontal overflow`, async ({ page }) => {
      await checkPage(page, path, heading);
    });
  }
});

for (const { path, heading } of appPages) {
  test(`${path} renders for a signed-in user without errors or overflow`, async ({ page }) => {
    await checkPage(page, path, heading);
  });
}

test("unknown routes show the styled 404 page", async ({ page }) => {
  const response = await page.goto("/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page doesn’t exist" })).toBeVisible();
});

test.describe("a brand-new account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("sees real zero totals and empty states, never invented figures", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Runs once");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(accounts.empty.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/dashboard");
    const summary = page.getByRole("region", { name: "Summary" });
    await expect(summary).toContainText("0.00");
    await expect(summary).toContainText("No overall monthly budget yet");
    await expect(page.getByText("No transactions yet")).toBeVisible();
    await expect(page.getByText("No spending to plot")).toBeVisible();
    await expect(page.getByText("No active budgets")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Set up your ledger" })).toBeVisible();
  });
});
