import "server-only";
import { Prisma, type PrismaClient } from "@prisma/client";
import { registerServerSchema } from "@/lib/validation/auth";
import { sendWelcome } from "../notifications";
import { hashPassword } from "./password";

export type RegisterResult =
  | { ok: true; userId: string; email: string }
  | { ok: false; error: "validation"; fieldErrors: Record<string, string> }
  | { ok: false; error: "email_taken" };

/**
 * Create a consumer account. The role is always CONSUMER: any role supplied
 * by the client is ignored because only validated fields are read.
 */
export async function registerConsumer(db: PrismaClient, input: unknown): Promise<RegisterResult> {
  const parsed = registerServerSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, error: "validation", fieldErrors };
  }

  const { name, email, password } = parsed.data;

  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return { ok: false, error: "email_taken" };

  try {
    const user = await db.user.create({
      data: { name, email, passwordHash: await hashPassword(password), role: "CONSUMER", status: "ACTIVE" },
      select: { id: true, email: true },
    });
    try {
      await sendWelcome(db, user.id);
    } catch (err) {
      console.error("Could not create the welcome notification", err);
    }
    return { ok: true, userId: user.id, email: user.email };
  } catch (err) {
    // A concurrent registration won the race on the unique index.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: "email_taken" };
    }
    throw err;
  }
}
