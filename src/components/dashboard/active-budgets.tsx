import Link from "next/link";
import { PiggyBank } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { BudgetProgress } from "@/server/budgets";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";

const periodName = { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly" } as const;

export function ActiveBudgets({ budgets, currency }: { budgets: BudgetProgress[]; currency: string }) {
  return (
    <Card>
      <CardHeader
        title="Active budgets"
        action={
          budgets.length > 0 ? (
            <ButtonLink href="/budgets" variant="ghost" size="sm">
              Manage
            </ButtonLink>
          ) : undefined
        }
      />
      {budgets.length === 0 ? (
        <EmptyState
          compact
          icon={<PiggyBank />}
          title="No budgets set"
          description="Budgets you create will be listed here with what’s left."
        />
      ) : (
        <ul className="mt-3 divide-y divide-line/80 border-t border-line">
          {budgets.slice(0, 5).map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
              <div className="min-w-0">
                <Link href={`/budgets/${b.id}`} className="block truncate text-sm font-medium text-ink hover:underline">
                  {b.name}
                </Link>
                <p className="text-xs text-muted">
                  {periodName[b.period]} · {formatShortDate(b.periodStart)}–{formatShortDate(addDays(b.periodEnd, -1))}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={cn("tabular text-sm font-semibold", b.remainingMinor < 0 ? "text-danger" : "text-ink")}>
                  {formatMoney(Math.abs(b.remainingMinor), currency)}
                </p>
                <p className="text-xs text-muted">{b.remainingMinor < 0 ? "over" : "left"}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
