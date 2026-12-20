import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/server/db";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  currency: string;
};

/**
 * The authoritative session check. The session cookie only identifies the
 * user; role, status and session validity are always re-read from the
 * database, so bans and role changes take effect on the next request.
 * Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !/^[a-f0-9]{24}$/i.test(id)) return null;

  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true, status: true, sessionVersion: true, currency: true },
  });

  if (!user || user.status !== "ACTIVE") return null;
  if (user.sessionVersion !== (session.user.sessionVersion ?? 0)) return null;

  return { id: user.id, name: user.name, email: user.email, role: user.role, currency: user.currency };
});

/** Use in protected pages and actions. Redirects to sign-in when there is no valid session. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?reason=signin");
  return user;
}

/** Use in admin pages and actions. Non-admins are sent to their dashboard. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");
  return user;
}
