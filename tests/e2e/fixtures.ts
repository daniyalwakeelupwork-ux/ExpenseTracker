import type { Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { E2E_DATABASE_URL } from "../../playwright.config";

export const E2E_PASSWORD = "Strong123";

export const accounts = {
  main: { name: "Ayesha Khan", email: "e2e.user@example.com" },
  banned: { name: "Banned Person", email: "e2e.banned@example.com" },
  wrongPassword: { name: "Typo Tester", email: "e2e.typo@example.com" },
  revoked: { name: "Revoked Session", email: "e2e.revoked@example.com" },
  empty: { name: "Empty Account", email: "e2e.empty@example.com" },
  // Expense and category tests get one account per project so parallel runs never see each other's data.
  ledgerDesktop: { name: "Ledger Desktop", email: "e2e.ledger.desktop@example.com" },
  ledgerTablet: { name: "Ledger Tablet", email: "e2e.ledger.tablet@example.com" },
  ledgerMobile: { name: "Ledger Mobile", email: "e2e.ledger.mobile@example.com" },
  filters: { name: "Filter Tester", email: "e2e.filters@example.com" },
  categories: { name: "Category Tester", email: "e2e.categories@example.com" },
  budgetDesktop: { name: "Budget Desktop", email: "e2e.budget.desktop@example.com" },
  budgetTablet: { name: "Budget Tablet", email: "e2e.budget.tablet@example.com" },
  budgetMobile: { name: "Budget Mobile", email: "e2e.budget.mobile@example.com" },
  notifyDesktop: { name: "Notify Desktop", email: "e2e.notify.desktop@example.com" },
  notifyTablet: { name: "Notify Tablet", email: "e2e.notify.tablet@example.com" },
  notifyMobile: { name: "Notify Mobile", email: "e2e.notify.mobile@example.com" },
  reportDesktop: { name: "Report Desktop", email: "e2e.report.desktop@example.com" },
  reportTablet: { name: "Report Tablet", email: "e2e.report.tablet@example.com" },
  reportMobile: { name: "Report Mobile", email: "e2e.report.mobile@example.com" },
  reportOther: { name: "Report Neighbour", email: "e2e.report.other@example.com" },
  // Created as an administrator by global-setup.
  admin: { name: "Avery Admin", email: "e2e.admin@example.com" },
  adminTargetDesktop: { name: "Target Desktop", email: "e2e.target.desktop@example.com" },
  adminTargetTablet: { name: "Target Tablet", email: "e2e.target.tablet@example.com" },
  adminTargetMobile: { name: "Target Mobile", email: "e2e.target.mobile@example.com" },
} as const;

export function ledgerAccount(project: string) {
  if (project === "tablet") return accounts.ledgerTablet;
  if (project === "mobile") return accounts.ledgerMobile;
  return accounts.ledgerDesktop;
}

export function budgetAccount(project: string) {
  if (project === "tablet") return accounts.budgetTablet;
  if (project === "mobile") return accounts.budgetMobile;
  return accounts.budgetDesktop;
}

export function notifyAccount(project: string) {
  if (project === "tablet") return accounts.notifyTablet;
  if (project === "mobile") return accounts.notifyMobile;
  return accounts.notifyDesktop;
}

export function reportAccount(project: string) {
  if (project === "tablet") return accounts.reportTablet;
  if (project === "mobile") return accounts.reportMobile;
  return accounts.reportDesktop;
}

export function adminTarget(project: string) {
  if (project === "tablet") return accounts.adminTargetTablet;
  if (project === "mobile") return accounts.adminTargetMobile;
  return accounts.adminTargetDesktop;
}

/** Sign in through the real form (for tests that need an account other than the shared one). */
export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/dashboard");
}

/** A tiny but genuine PNG file. */
export const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

export function e2eDb() {
  return new PrismaClient({ datasourceUrl: E2E_DATABASE_URL });
}
