"use server";

import { revalidatePath } from "next/cache";
import { createCategory, deleteCategory, updateCategory } from "@/server/categories";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";

export type CategoryActionState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string };

const TOO_FAST = "You’re making changes very quickly. Please wait a moment and try again.";
const NOT_FOUND = "This category no longer exists, or it can’t be changed.";

function refresh() {
  // Category names appear in the add-expense form on every signed-in page.
  revalidatePath("/", "layout");
}

export async function createCategoryAction(input: unknown): Promise<CategoryActionState> {
  const user = await requireUser();
  if (!rateLimit(`category-write:${user.id}`, 30, 60_000).ok) return { error: TOO_FAST };
  const result = await createCategory(db, user.id, input);
  if (!result.ok) return { error: result.error ?? "Please check the highlighted fields.", fieldErrors: result.fieldErrors };
  refresh();
  return { ok: true };
}

export async function updateCategoryAction(categoryId: string, input: unknown): Promise<CategoryActionState> {
  const user = await requireUser();
  if (typeof categoryId !== "string") return { error: "Invalid request." };
  if (!rateLimit(`category-write:${user.id}`, 30, 60_000).ok) return { error: TOO_FAST };
  const result = await updateCategory(db, user.id, categoryId, input);
  if (!result.ok) {
    if (result.notFound) return { error: NOT_FOUND };
    return { error: result.error ?? "Please check the highlighted fields.", fieldErrors: result.fieldErrors };
  }
  refresh();
  return { ok: true };
}

export async function deleteCategoryAction(categoryId: string): Promise<CategoryActionState> {
  const user = await requireUser();
  if (typeof categoryId !== "string") return { error: "Invalid request." };
  if (!rateLimit(`category-write:${user.id}`, 30, 60_000).ok) return { error: TOO_FAST };
  const result = await deleteCategory(db, user.id, categoryId);
  if (!result.ok) return { error: result.notFound ? NOT_FOUND : (result.error ?? "The category could not be deleted.") };
  refresh();
  const n = result.movedExpenses;
  return { ok: true, message: n > 0 ? `${n} expense${n === 1 ? "" : "s"} moved to Other.` : undefined };
}
