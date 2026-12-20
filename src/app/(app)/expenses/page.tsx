import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { ExpenseBrowser } from "@/components/expenses/expense-browser";
import { QuickAddButton } from "@/components/expenses/quick-add";
import { PageHeader } from "@/components/ui/page-header";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone, toISODate } from "@/lib/dates";
import { parseExpenseQuery } from "@/lib/expense-query";
import { requireUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/categories";
import { db } from "@/server/db";
import { listExpenses } from "@/server/expenses";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const user = await requireUser();
  const query = parseExpenseQuery(await searchParams);
  const [list, categories] = await Promise.all([
    listExpenses(db, user.id, query),
    listCategoriesForUser(db, user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Expenses"
        description="Every expense you’ve recorded. Search, filter and sort them, or open one to edit it."
        actions={<QuickAddButton leadingIcon={<Plus className="size-4" aria-hidden="true" />} />}
      />
      <ExpenseBrowser
        query={{ ...query, page: list.page }}
        rows={list.rows.map((r) => ({ ...r, categoryId: r.category.id }))}
        total={list.total}
        totalMinor={list.totalMinor}
        pageCount={list.pageCount}
        hasAnyExpenses={list.hasAnyExpenses}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        currency={user.currency}
        today={toISODate(todayInTimeZone(appTimeZone()))}
      />
    </>
  );
}
