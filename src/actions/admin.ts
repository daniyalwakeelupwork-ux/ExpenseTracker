"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { createSharedCategory, deleteSharedCategory, updateSharedCategory } from "@/server/admin/categories";
import { banUser, changeRole, unbanUser, type AdminResult } from "@/server/admin/users";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";

/**
 * Admin actions. The role check here is the first line; every operation
 * checks again inside its transaction that the actor is still an active
 * administrator. Nothing the browser sends (such as a role) is trusted.
 */
async function admin(): Promise<{ id: string } | { error: AdminResult }> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return { error: { ok: false, error: "You need to be an administrator to do that." } };
  if (!rateLimit(`admin-write:${user.id}`, 60, 60_000).ok) {
    return { error: { ok: false, error: "You’re making changes very quickly. Please wait a moment and try again." } };
  }
  return { id: user.id };
}

const isId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const INVALID: AdminResult = { ok: false, error: "Invalid request." };

function refreshUsers(userId: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/admin/users/${userId}`);
}

export async function banUserAction(userId: unknown, input: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  if (!isId(userId)) return INVALID;
  const result = await banUser(db, a.id, userId, input);
  if (result.ok) refreshUsers(userId);
  return result;
}

export async function unbanUserAction(userId: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  if (!isId(userId)) return INVALID;
  const result = await unbanUser(db, a.id, userId);
  if (result.ok) refreshUsers(userId);
  return result;
}

export async function changeRoleAction(userId: unknown, input: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  if (!isId(userId)) return INVALID;
  const result = await changeRole(db, a.id, userId, input);
  if (result.ok) refreshUsers(userId);
  return result;
}

function refreshCategories() {
  // Shared categories appear in every member's forms and lists.
  revalidatePath("/", "layout");
}

export async function createSharedCategoryAction(input: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  const result = await createSharedCategory(db, a.id, input);
  if (result.ok) refreshCategories();
  return result;
}

export async function updateSharedCategoryAction(categoryId: unknown, input: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  if (!isId(categoryId)) return INVALID;
  const result = await updateSharedCategory(db, a.id, categoryId, input);
  if (result.ok) refreshCategories();
  return result;
}

export async function deleteSharedCategoryAction(categoryId: unknown): Promise<AdminResult> {
  const a = await admin();
  if ("error" in a) return a.error;
  if (!isId(categoryId)) return INVALID;
  const result = await deleteSharedCategory(db, a.id, categoryId);
  if (result.ok) refreshCategories();
  return result;
}
