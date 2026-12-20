import { expect, test } from "@playwright/test";

const isDesktop = (name: string) => name === "desktop";

test.describe("signed-in pages use the website layout", () => {
  test("the header carries the site's main links and marks the current page", async ({ page }, info) => {
    test.skip(!isDesktop(info.project.name), "Header links show on wide screens");
    await page.goto("/dashboard");
    const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Budgets" }).click();
    await expect(page).toHaveURL(/\/budgets$/);
    await expect(nav.getByRole("link", { name: "Budgets" })).toHaveAttribute("aria-current", "page");
  });

  test("there is no app chrome: no sidebar, drawer or bottom tab bar", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Quick navigation" })).toHaveCount(0);
    await expect(page.getByText("Workspace", { exact: true })).toHaveCount(0);
  });

  test("every signed-in page ends with the site footer", async ({ page }) => {
    for (const path of ["/dashboard", "/expenses", "/budgets", "/settings"]) {
      await page.goto(path);
      const footer = page.getByRole("contentinfo");
      await expect(footer).toBeVisible();
      await expect(footer.getByRole("link", { name: "Reports" })).toBeVisible();
    }
  });

  test("on smaller screens a menu button opens the site links", async ({ page }, info) => {
    test.skip(isDesktop(info.project.name), "Menu is for tablet and mobile");
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open menu" }).click();
    const menu = page.getByRole("navigation", { name: "Site menu" });
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Reports" }).click();
    await expect(page).toHaveURL(/\/reports$/);
    await expect(menu).toBeHidden();
  });

  test("the logo leads back to the public homepage", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "EXPENSE TRACKER home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1, name: /Know where your money goes/ })).toBeVisible();
  });
});

test("account menu opens and closes with the keyboard", async ({ page }, info) => {
  test.skip(!isDesktop(info.project.name), "Account menu is in the wide header");
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: "Account menu" });
  await trigger.click();
  await expect(page.getByRole("menu", { name: "Account" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(trigger).toBeFocused();
});

test.describe("public website", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("header links reach the sign-in and registration pages", async ({ page }, info) => {
    await page.goto("/");
    if (info.project.name === "mobile") {
      await page.getByRole("button", { name: "Open menu" }).click();
      await page.getByRole("navigation", { name: "Site menu" }).getByRole("link", { name: "Create account" }).click();
    } else {
      await page.getByRole("banner").getByRole("link", { name: "Create account" }).click();
    }
    await expect(page).toHaveURL(/\/register$/);
    await page.getByRole("link", { name: /Back to website|Home/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("section links scroll to their sections", async ({ page }, info) => {
    test.skip(info.project.name === "mobile", "Desktop header links");
    await page.goto("/");
    await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Security" }).click();
    await expect(page).toHaveURL(/#security$/);
    await expect(page.getByRole("heading", { name: "Financial records deserve careful handling." })).toBeInViewport();
  });
});

test("the public header offers the dashboard to signed-in users", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "Desktop header");
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Go to dashboard" })).toBeVisible();
});
