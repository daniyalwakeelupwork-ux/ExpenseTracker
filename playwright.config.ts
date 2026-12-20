import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

// End-to-end tests run against their own database (name must end in "_test").
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "mongodb://127.0.0.1:27017/expense-tracker_e2e_test?replicaSet=rs0&directConnection=true";

// Receipts uploaded during end-to-end runs go to their own folder, wiped by global setup.
export const E2E_RECEIPT_DIR = "storage/e2e-receipts";

const signedIn = { storageState: "tests/e2e/.auth/user.json" };

const device = (ip: string) => ({ extraHTTPHeaders: { "x-forwarded-for": ip } });

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  // Sign-in involves deliberate password hashing work, so allow navigations more time.
  expect: { timeout: 15_000 },
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    // Each project acts as a separate device, so together they don't trip the per-device sign-in limit.
    { name: "desktop", dependencies: ["setup"], use: { ...devices["Desktop Chrome"], ...signedIn, ...device("10.0.0.1") } },
    {
      name: "tablet",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, ...signedIn, ...device("10.0.0.2") },
    },
    { name: "mobile", dependencies: ["setup"], use: { ...devices["Pixel 7"], ...signedIn, ...device("10.0.0.3") } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    // The component showcase is hidden in production builds; the tests use it to exercise shared components.
    env: { DATABASE_URL: E2E_DATABASE_URL, RECEIPT_STORAGE_DIR: E2E_RECEIPT_DIR, ENABLE_DESIGN_SYSTEM: "true" },
  },
});
