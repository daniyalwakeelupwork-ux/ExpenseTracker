import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { bootstrapAdmin } from "@/server/admin/bootstrap";
import { LOCKOUT_MINUTES, MAX_FAILED_ATTEMPTS, verifyCredentials } from "@/server/auth/credentials";
import { registerConsumer } from "@/server/auth/register";
import { db, resetDatabase } from "./helpers";

const valid = { name: "  Ayesha   Khan ", email: "  Ayesha@Example.COM ", password: "Strong123", confirmPassword: "Strong123" };

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("registration", () => {
  it("creates a consumer with a normalised email and a bcrypt hash, never the plain password", async () => {
    const result = await registerConsumer(db, valid);
    expect(result.ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { email: "ayesha@example.com" } });
    expect(user.name).toBe("Ayesha Khan");
    expect(user.role).toBe("CONSUMER");
    expect(user.status).toBe("ACTIVE");
    expect(user.passwordHash).not.toContain("Strong123");
    expect(user.passwordHash).toMatch(/^\$2[aby]\$1[0-4]\$/);
  });

  it("ignores a role supplied by the client", async () => {
    const result = await registerConsumer(db, { ...valid, role: "ADMIN", status: "ACTIVE" });
    expect(result.ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { email: "ayesha@example.com" } });
    expect(user.role).toBe("CONSUMER");
  });

  it("rejects duplicate emails regardless of case or spacing", async () => {
    await registerConsumer(db, valid);
    const again = await registerConsumer(db, { ...valid, email: "AYESHA@example.com" });
    expect(again).toEqual({ ok: false, error: "email_taken" });
    expect(await db.user.count()).toBe(1);
  });

  it("rejects duplicates even when two registrations race", async () => {
    const results = await Promise.all([registerConsumer(db, valid), registerConsumer(db, valid)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.user.count()).toBe(1);
  });

  it("validates input on the server", async () => {
    const result = await registerConsumer(db, { ...valid, password: "weak", confirmPassword: "weak" });
    expect(result.ok).toBe(false);
    if (!result.ok && result.error === "validation") expect(result.fieldErrors.password).toBeTruthy();
    expect(await db.user.count()).toBe(0);
  });
});

describe("credential verification", () => {
  beforeEach(async () => {
    await registerConsumer(db, valid);
  });

  it("accepts the right password and records the sign-in", async () => {
    const result = await verifyCredentials(db, "AYESHA@example.com", "Strong123");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.user).not.toHaveProperty("passwordHash");
    const user = await db.user.findUniqueOrThrow({ where: { email: "ayesha@example.com" } });
    expect(user.lastLoginAt).not.toBeNull();
  });

  it("rejects a wrong password and an unknown email with the same reason", async () => {
    expect(await verifyCredentials(db, "ayesha@example.com", "Wrong123")).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyCredentials(db, "nobody@example.com", "Strong123")).toEqual({ ok: false, reason: "invalid" });
  });

  it(`locks the account for ${LOCKOUT_MINUTES} minutes after ${MAX_FAILED_ATTEMPTS} failures`, async () => {
    const now = new Date();
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      expect((await verifyCredentials(db, "ayesha@example.com", "Wrong123", now)).ok).toBe(false);
    }
    expect(await verifyCredentials(db, "ayesha@example.com", "Wrong123", now)).toEqual({ ok: false, reason: "locked" });
    // Even the right password is refused while locked.
    expect(await verifyCredentials(db, "ayesha@example.com", "Strong123", now)).toEqual({ ok: false, reason: "locked" });
    // After the lockout window it works again.
    const later = new Date(now.getTime() + (LOCKOUT_MINUTES + 1) * 60_000);
    expect((await verifyCredentials(db, "ayesha@example.com", "Strong123", later)).ok).toBe(true);
  });

  it("refuses banned users", async () => {
    await db.user.update({ where: { email: "ayesha@example.com" }, data: { status: "BANNED", bannedAt: new Date() } });
    expect(await verifyCredentials(db, "ayesha@example.com", "Strong123")).toEqual({ ok: false, reason: "banned" });
  });

  it("does not reveal a ban to someone without the password", async () => {
    await db.user.update({ where: { email: "ayesha@example.com" }, data: { status: "BANNED" } });
    expect(await verifyCredentials(db, "ayesha@example.com", "Wrong123")).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("administrator bootstrap", () => {
  it("creates an administrator and records it in the audit log", async () => {
    const result = await bootstrapAdmin(db, { name: "Site Admin", email: "Admin@Example.com", password: "Admin12345" });
    expect(result).toMatchObject({ ok: true, action: "created" });
    const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@example.com" } });
    expect(admin.role).toBe("ADMIN");
    expect(admin.passwordHash).not.toContain("Admin12345");
    const log = await db.auditLog.findFirstOrThrow({ where: { actorId: admin.id } });
    expect(log.action).toBe("ADMIN_BOOTSTRAPPED");
  });

  it("requires a strong password", async () => {
    const result = await bootstrapAdmin(db, { name: "Site Admin", email: "admin@example.com", password: "password" });
    expect(result.ok).toBe(false);
    expect(await db.user.count()).toBe(0);
  });

  it("only promotes an existing account when explicitly asked", async () => {
    await registerConsumer(db, valid);
    const refused = await bootstrapAdmin(db, { name: "", email: "ayesha@example.com" });
    expect(refused.ok).toBe(false);
    const promoted = await bootstrapAdmin(db, { name: "", email: "ayesha@example.com" }, { promoteExisting: true });
    expect(promoted).toMatchObject({ ok: true, action: "promoted" });
    const user = await db.user.findUniqueOrThrow({ where: { email: "ayesha@example.com" } });
    expect(user.role).toBe("ADMIN");
    expect(user.sessionVersion).toBe(1);
  });
});
