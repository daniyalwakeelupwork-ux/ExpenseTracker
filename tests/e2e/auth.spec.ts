import { expect, test } from "@playwright/test";
import { accounts, e2eDb, E2E_PASSWORD } from "./fixtures";

// Auth flows run once (desktop) to stay inside the per-device rate limits.
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "Auth flows run on desktop only");
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("protected pages redirect to sign-in and return afterwards", async ({ page }) => {
    await page.goto("/budgets");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
    await expect(page.getByText("Please sign in to continue.")).toBeVisible();
    await page.getByLabel("Email address").fill(accounts.main.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => url.pathname === "/budgets", { timeout: 15_000 });
  });

  test("registration creates an account, signs in, and sign-out ends the session", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Bilal Ahmed");
    await page.getByLabel("Email address").fill("Bilal.Ahmed@Example.com");
    await page.getByLabel("Password", { exact: true }).fill("Newuser123");
    await page.getByLabel("Confirm password").fill("Newuser123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { level: 1, name: "Welcome, Bilal" })).toBeVisible();

    const db = e2eDb();
    const user = await db.user.findUniqueOrThrow({ where: { email: "bilal.ahmed@example.com" } });
    await db.$disconnect();
    expect(user.role).toBe("CONSUMER");
    expect(user.passwordHash).not.toContain("Newuser123");

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login\?reason=signedout/);
    await expect(page.getByText("You have been signed out.")).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("duplicate email registration is refused", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Someone Else");
    await page.getByLabel("Email address").fill(accounts.main.email.toUpperCase());
    await page.getByLabel("Password", { exact: true }).fill("Another123");
    await page.getByLabel("Confirm password").fill("Another123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("An account with this email already exists.")).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test("a wrong password is rejected with a generic message", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(accounts.wrongPassword.email);
    await page.getByLabel("Password", { exact: true }).fill("Wrong12345");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText("Incorrect email or password.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("banned users cannot sign in", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(accounts.banned.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText("This account has been suspended");
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("banning a user ends their existing session", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(accounts.revoked.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    const db = e2eDb();
    await db.user.update({ where: { email: accounts.revoked.email }, data: { status: "BANNED" } });
    await db.$disconnect();

    await page.goto("/expenses");
    await expect(page).toHaveURL(/\/login/);
  });

  test("forged callback URLs cannot redirect off-site", async ({ page }) => {
    await page.goto("/login?callbackUrl=//evil.example/steal");
    await page.getByLabel("Email address").fill(accounts.main.email);
    await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/localhost:\d+\/dashboard$/);
  });
});

test.describe("signed in", () => {
  test("auth pages send signed-in users to the dashboard", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/register");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("the session endpoint never exposes the password hash", async ({ page }) => {
    const res = await page.request.get("/api/auth/session");
    const body = await res.text();
    expect(body).toContain(accounts.main.email);
    expect(body).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  test("the account menu shows the signed-in user", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Account menu" }).click();
    const menu = page.getByRole("menu", { name: "Account" });
    await expect(menu).toContainText(accounts.main.name);
    await expect(menu).toContainText(accounts.main.email);
  });
});
