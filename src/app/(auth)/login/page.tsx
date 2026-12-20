import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthHeading } from "@/components/auth/auth-heading";
import { LoginForm } from "@/components/auth/login-form";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

const notices: Record<string, { tone: "info" | "success"; text: string }> = {
  signedout: { tone: "success", text: "You have been signed out." },
  signin: { tone: "info", text: "Please sign in to continue." },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const callbackUrl = typeof params.callbackUrl === "string" ? params.callbackUrl : undefined;

  if (await getCurrentUser()) redirect(safeRedirectPath(callbackUrl));

  const reason = typeof params.reason === "string" ? notices[params.reason] : undefined;
  const notice = reason ?? (callbackUrl ? notices.signin : undefined);

  return (
    <>
      <AuthHeading title="Welcome back" description="Sign in to continue to your expenses and budgets." />
      <LoginForm callbackUrl={callbackUrl} notice={notice} />
    </>
  );
}
