"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { markAllRead, setNotificationRead } from "@/server/notifications";
import { rateLimit } from "@/server/rate-limit";

export type NotificationActionState = { ok?: boolean; error?: string; count?: number };

function refresh() {
  // The unread count is shown in the header on every signed-in page.
  revalidatePath("/", "layout");
}

export async function setNotificationReadAction(id: string, read: boolean): Promise<NotificationActionState> {
  const user = await requireUser();
  if (typeof id !== "string" || typeof read !== "boolean") return { error: "Invalid request." };
  if (!rateLimit(`notification-write:${user.id}`, 120, 60_000).ok) return { error: "Please wait a moment and try again." };
  const ok = await setNotificationRead(db, user.id, id, read);
  if (!ok) return { error: "This notification no longer exists." };
  refresh();
  return { ok: true };
}

export async function markAllReadAction(): Promise<NotificationActionState> {
  const user = await requireUser();
  if (!rateLimit(`notification-write:${user.id}`, 120, 60_000).ok) return { error: "Please wait a moment and try again." };
  const count = await markAllRead(db, user.id);
  refresh();
  return { ok: true, count };
}
