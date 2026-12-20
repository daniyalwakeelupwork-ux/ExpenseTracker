import "server-only";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { displayName, newPassword } from "@/lib/validation/auth";
import { normalizeEmail, normalizeName } from "@/lib/validation/normalize";
import { hashPassword } from "@/server/auth/password";

const adminInput = z.object({
  name: displayName.transform(normalizeName),
  email: z.string().trim().pipe(z.email("Enter a valid email address")).transform(normalizeEmail),
  password: newPassword,
});

export type BootstrapResult =
  | { ok: true; action: "created" | "promoted" | "already_admin"; userId: string }
  | { ok: false; error: string };

/**
 * Create the first administrator, or promote an existing account.
 * Only reachable from the command line (scripts/create-admin.ts), which
 * requires direct access to the server and database. There are no default
 * credentials anywhere in the codebase.
 */
export async function bootstrapAdmin(
  db: PrismaClient,
  input: { name: string; email: string; password?: string },
  options: { promoteExisting?: boolean } = {},
): Promise<BootstrapResult> {
  const email = normalizeEmail(input.email ?? "");
  const existing = await db.user.findUnique({ where: { email }, select: { id: true, role: true, email: true } });

  if (existing) {
    if (existing.role === "ADMIN") return { ok: true, action: "already_admin", userId: existing.id };
    if (!options.promoteExisting) {
      return { ok: false, error: `An account for ${email} already exists. Re-run with --promote to make it an administrator.` };
    }
    await db.$transaction([
      db.user.update({
        where: { id: existing.id },
        // Bump the session version so existing sessions pick up the new role cleanly.
        data: { role: "ADMIN", sessionVersion: { increment: 1 } },
      }),
      db.auditLog.create({
        data: {
          actorId: existing.id,
          actorEmail: existing.email,
          action: "ADMIN_BOOTSTRAPPED",
          targetType: "User",
          targetId: existing.id,
          targetLabel: existing.email,
          metadata: { via: "cli", change: "promoted", from: "CONSUMER", to: "ADMIN" },
        },
      }),
    ]);
    return { ok: true, action: "promoted", userId: existing.id };
  }

  const parsed = adminInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };

  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      role: "ADMIN",
      status: "ACTIVE",
    },
    select: { id: true, email: true },
  });
  await db.auditLog.create({
    data: {
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_BOOTSTRAPPED",
      targetType: "User",
      targetId: user.id,
      targetLabel: user.email,
      metadata: { via: "cli", change: "created" },
    },
  });
  return { ok: true, action: "created", userId: user.id };
}
