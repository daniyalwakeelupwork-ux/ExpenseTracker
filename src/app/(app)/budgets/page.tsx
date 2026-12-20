import type { Metadata } from "next";
import { BudgetBoard } from "@/components/budgets/budget-board";
import { NewBudgetButton } from "@/components/budgets/new-budget-button";
import { PageHeader } from "@/components/ui/page-header";
import { appTimeZone } from "@/lib/config";
import { startOfMonth, todayInTimeZone, toISODate } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { listBudgets } from "@/server/budgets";
import { listCategoriesForUser } from "@/server/categories";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Budgets" };

export default async function BudgetsPage() {
  const user = await requireUser();
  const today = todayInTimeZone(appTimeZone());
  const [budgets, categories] = await Promise.all([listBudgets(db, user.id, today), listCategoriesForUser(db, user.id)]);
  const options = categories.map((c) => ({ id: c.id, name: c.name }));
  const defaultStart = toISODate(startOfMonth(today));

  return (
    <>
      <PageHeader
        title="Budgets"
        description="Limits for a day, a week or a month, for all your spending or one category, with live progress."
        actions={<NewBudgetButton categories={options} currency={user.currency} defaultStart={defaultStart} />}
      />
      <BudgetBoard budgets={budgets} categories={options} currency={user.currency} defaultStart={defaultStart} />
    </>
  );
}
