"use server";

import { headers } from "next/headers";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, signOut } from "@/auth";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { loginServerSchema } from "@/lib/validation/auth";
import { LOCKOUT_MINUTES } from "@/server/auth/credentials";
import { registerConsumer } from "@/server/auth/register";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";

export type AuthActionState = {
  error?: string;
  fieldErrors?: Record<string, string>;
};

async function clientKey() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

const TOO_MANY = "Too many attempts from this device. Please wait a few minutes and try again.";

export async function loginAction(input: { email: string; password: string; callbackUrl?: string }): Promise<AuthActionState> {
  const parsed = loginServerSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a valid email address and password." };

  if (!rateLimit(`login:${await clientKey()}`, 20, 10 * 60_000).ok) return { error: TOO_MANY };

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeRedirectPath(parsed.data.callbackUrl),
    });
    return {};
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      if (err.code === "locked") {
        return { error: `Too many failed sign-in attempts. Try again in ${LOCKOUT_MINUTES} minutes.` };
      }
      if (err.code === "banned") {
        return { error: "This account has been suspended. Contact an administrator if you think this is a mistake." };
      }
      return { error: "Incorrect email or password." };
    }
    if (err instanceof AuthError) return { error: "Sign-in failed. Please try again." };
    throw err; // Includes Next.js redirect signals on success.
  }
}

export async function registerAction(input: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<AuthActionState> {
  if (!rateLimit(`register:${await clientKey()}`, 5, 10 * 60_000).ok) return { error: TOO_MANY };

  // Only these four fields are forwarded; anything else (e.g. a forged role) is dropped.
  const result = await registerConsumer(db, {
    name: input?.name,
    email: input?.email,
    password: input?.password,
    confirmPassword: input?.confirmPassword,
  });

  if (!result.ok) {
    if (result.error === "email_taken") {
      return { fieldErrors: { email: "An account with this email already exists." } };
    }
    return { error: "Please correct the highlighted fields.", fieldErrors: result.fieldErrors };
  }

  try {
    await signIn("credentials", { email: result.email, password: input.password, redirectTo: "/dashboard?welcome=1" });
    return {};
  } catch (err) {
    if (err instanceof AuthError) {
      return { error: "Your account was created, but signing in failed. Please sign in." };
    }
    throw err;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login?reason=signedout" });
}
