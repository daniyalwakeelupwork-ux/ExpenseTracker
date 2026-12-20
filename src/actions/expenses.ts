"use server";

import { revalidatePath } from "next/cache";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone } from "@/lib/dates";
import { createExpense, deleteExpense, expenseInputFromForm, updateExpense } from "@/server/expenses";
import { syncNotificationsSafely } from "@/server/notifications";
import { receiptFromForm } from "@/server/receipts";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";

export type ExpenseActionState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string> };

const TOO_FAST = "You’re making changes very quickly. Please wait a moment and try again.";
const NOT_FOUND = "This expense no longer exists, or it isn’t yours.";

async function afterChange(userId: string) {
  // Budget alerts and milestones follow every change to spending, including edits and deletes.
  await syncNotificationsSafely(db, userId, todayInTimeZone(appTimeZone()));
  refreshExpensePages();
}

function refreshExpensePages() {
  revalidatePath("/dashboard");
  revalidatePath("/expenses");
  revalidatePath("/categories");
  revalidatePath("/budgets", "layout");
  revalidatePath("/notifications");
}

export async function createExpenseAction(form: FormData): Promise<ExpenseActionState> {
  const user = await requireUser();
  if (!(form instanceof FormData)) return { error: "Invalid request." };
  if (!rateLimit(`expense-write:${user.id}`, 60, 60_000).ok) return { error: TOO_FAST };

  const result = await createExpense(
    db,
    user.id,
    expenseInputFromForm(form),
    todayInTimeZone(appTimeZone()),
    receiptFromForm(form),
  );
  if (!result.ok) return { fieldErrors: result.fieldErrors, error: "Please check the highlighted fields." };
  await afterChange(user.id);
  return { ok: true };
}

export async function updateExpenseAction(expenseId: string, form: FormData): Promise<ExpenseActionState> {
  const user = await requireUser();
  if (typeof expenseId !== "string" || !(form instanceof FormData)) return { error: "Invalid request." };
  if (!rateLimit(`expense-write:${user.id}`, 60, 60_000).ok) return { error: TOO_FAST };

  const result = await updateExpense(db, user.id, expenseId, expenseInputFromForm(form), todayInTimeZone(appTimeZone()), {
    receiptFile: receiptFromForm(form),
    removeReceipt: form.get("removeReceipt") === "1",
  });
  if (!result.ok) {
    if (result.notFound) return { error: NOT_FOUND };
    return { fieldErrors: result.fieldErrors, error: "Please check the highlighted fields." };
  }
  await afterChange(user.id);
  return { ok: true };
}

export async function deleteExpenseAction(expenseId: string): Promise<ExpenseActionState> {
  const user = await requireUser();
  if (typeof expenseId !== "string") return { error: "Invalid request." };
  if (!rateLimit(`expense-write:${user.id}`, 60, 60_000).ok) return { error: TOO_FAST };

  const result = await deleteExpense(db, user.id, expenseId);
  if (!result.ok) return { error: NOT_FOUND };
  await afterChange(user.id);
  return { ok: true };
}
