import "server-only";
import type { PrismaClient, Role } from "@prisma/client";
import { normalizeEmail } from "@/lib/validation/normalize";
import { burnPasswordCheck, verifyPassword } from "./password";

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export type CredentialsResult =
  | { ok: true; user: { id: string; name: string; email: string; role: Role; sessionVersion: number } }
  | { ok: false; reason: "invalid" | "locked" | "banned" };

/**
 * Check an email/password pair. Handles timing-safe unknown-email checks,
 * temporary lockout after repeated failures, and banned accounts.
 */
export async function verifyCredentials(
  db: PrismaClient,
  rawEmail: string,
  password: string,
  now = new Date(),
): Promise<CredentialsResult> {
  const email = normalizeEmail(rawEmail);
  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      passwordHash: true,
      sessionVersion: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });

  if (!user) {
    await burnPasswordCheck(password);
    return { ok: false, reason: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    await burnPasswordCheck(password);
    return { ok: false, reason: "locked" };
  }

  const valid = await verifyPassword(password, user.passwordHash);

  if (!valid) {
    const attempts = user.failedLoginAttempts + 1;
    const lock = attempts >= MAX_FAILED_ATTEMPTS;
    await db.user.update({
      where: { id: user.id },
      data: lock
        ? { failedLoginAttempts: 0, lockedUntil: new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) }
        : { failedLoginAttempts: attempts },
    });
    return { ok: false, reason: lock ? "locked" : "invalid" };
  }

  // Only reveal a suspension once the password is proven correct.
  if (user.status === "BANNED") return { ok: false, reason: "banned" };

  await db.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: now },
  });

  return {
    ok: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, sessionVersion: user.sessionVersion },
  };
}
