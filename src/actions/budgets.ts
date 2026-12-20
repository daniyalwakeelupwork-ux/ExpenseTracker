"use server";

import { revalidatePath } from "next/cache";
import { createBudget, deleteBudget, setBudgetActive, updateBudget } from "@/server/budgets";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { syncNotificationsSafely } from "@/server/notifications";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";

export type BudgetActionState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; budgetId?: string };

const TOO_FAST = "You’re making changes very quickly. Please wait a moment and try again.";
const NOT_FOUND = "This budget no longer exists, or it isn’t yours.";

async function afterChange(userId: string) {
  await syncNotificationsSafely(db, userId, todayInTimeZone(appTimeZone()));
  refresh();
}

function refresh() {
  revalidatePath("/notifications");
  revalidatePath("/budgets", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/categories");
}

async function guard() {
  const user = await requireUser();
  return { user, limited: !rateLimit(`budget-write:${user.id}`, 30, 60_000).ok };
}

export async function createBudgetAction(input: unknown): Promise<BudgetActionState> {
  const { user, limited } = await guard();
  if (limited) return { error: TOO_FAST };
  const result = await createBudget(db, user.id, input);
  if (!result.ok) return { error: result.error ?? "Please check the highlighted fields.", fieldErrors: result.fieldErrors };
  await afterChange(user.id);
  return { ok: true, budgetId: result.budgetId };
}

export async function updateBudgetAction(budgetId: string, input: unknown): Promise<BudgetActionState> {
  const { user, limited } = await guard();
  if (typeof budgetId !== "string") return { error: "Invalid request." };
  if (limited) return { error: TOO_FAST };
  const result = await updateBudget(db, user.id, budgetId, input);
  if (!result.ok) {
    if (result.notFound) return { error: NOT_FOUND };
    return { error: result.error ?? "Please check the highlighted fields.", fieldErrors: result.fieldErrors };
  }
  await afterChange(user.id);
  return { ok: true, budgetId };
}

export async function setBudgetActiveAction(budgetId: string, isActive: boolean): Promise<BudgetActionState> {
  const { user, limited } = await guard();
  if (typeof budgetId !== "string" || typeof isActive !== "boolean") return { error: "Invalid request." };
  if (limited) return { error: TOO_FAST };
  const result = await setBudgetActive(db, user.id, budgetId, isActive);
  if (!result.ok) return { error: NOT_FOUND };
  await afterChange(user.id);
  return { ok: true };
}

export async function deleteBudgetAction(budgetId: string): Promise<BudgetActionState> {
  const { user, limited } = await guard();
  if (typeof budgetId !== "string") return { error: "Invalid request." };
  if (limited) return { error: TOO_FAST };
  const result = await deleteBudget(db, user.id, budgetId);
  if (!result.ok) return { error: NOT_FOUND };
  refresh();
  return { ok: true };
}
