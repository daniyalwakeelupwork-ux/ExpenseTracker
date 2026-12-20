import { execSync } from "node:child_process";
import bcrypt from "bcryptjs";
import { rmSync } from "node:fs";
import { E2E_DATABASE_URL, E2E_RECEIPT_DIR } from "../../playwright.config";
import { accounts, e2eDb, E2E_PASSWORD } from "./fixtures";

export default async function globalSetup() {
  const dbName = new URL(E2E_DATABASE_URL.replace(/^mongodb:/, "http:")).pathname.slice(1);
  if (!dbName.endsWith("_test")) throw new Error(`Refusing to reset non-test database "${dbName}".`);

  execSync("npx prisma db push --skip-generate", {
    stdio: "ignore",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });

  rmSync(E2E_RECEIPT_DIR, { recursive: true, force: true });

  const db = e2eDb();
  try {
    await db.auditLog.deleteMany();
    await db.notification.deleteMany();
    await db.budget.deleteMany();
    await db.expense.deleteMany();
    await db.category.deleteMany();
    await db.account.deleteMany();
    await db.user.deleteMany();

    const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);
    for (const [key, a] of Object.entries(accounts)) {
      await db.user.create({
        data: {
          ...a,
          passwordHash,
          role: key === "admin" ? "ADMIN" : "CONSUMER",
          status: key === "banned" ? "BANNED" : "ACTIVE",
          bannedAt: key === "banned" ? new Date() : null,
        },
      });
    }
  } finally {
    await db.$disconnect();
  }
}
