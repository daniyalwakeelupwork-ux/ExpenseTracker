import { PiggyBank } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { WARNING_THRESHOLD } from "@/lib/budget";
import { formatMoney } from "@/lib/money";
import type { BudgetProgress } from "@/server/budgets";
import { BudgetMeter, BudgetStateTag, budgetStateLabel } from "./budget-meter";

const periodLabel = { DAILY: "Today", WEEKLY: "This week", MONTHLY: "This month" } as const;

export function BudgetConsumption({ budgets, currency }: { budgets: BudgetProgress[]; currency: string }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Budget consumption"
        description="Share of each active budget used in its current period"
        action={
          budgets.length > 0 ? (
            <span className="hidden items-center gap-3 text-xs text-muted sm:inline-flex">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 border-l-[1.5px] border-dashed border-muted" />
                {WARNING_THRESHOLD}% warning · 100% limit
              </span>
            </span>
          ) : undefined
        }
      />
      {budgets.length === 0 ? (
        <EmptyState
          compact
          icon={<PiggyBank />}
          title="No active budgets"
          description="Create a daily, weekly or monthly budget to track how much of it you’ve used."
          action={
            <ButtonLink href="/budgets" variant="secondary" size="sm">
              Go to budgets
            </ButtonLink>
          }
          className="pb-10"
        />
      ) : (
        <ul className="flex flex-col gap-5 px-5 pb-6 pt-5 sm:px-6" aria-label="Budget consumption">
          {budgets.map((b) => (
            <li key={b.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 text-[13px]">
                  <span className="font-semibold text-ink">{b.name}</span>
                  <span className="ml-2 text-muted">
                    {periodLabel[b.period]}
                    {b.categoryName ? ` · ${b.categoryName}` : " · All categories"}
                  </span>
                </p>
                <p className="tabular text-[13px] font-semibold text-ink">
                  {Math.round(b.percent)}%
                  <span className="sr-only"> used, {budgetStateLabel(b.state)}</span>
                </p>
              </div>
              <div className="mt-2">
                <BudgetMeter percent={b.percent} state={b.state} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span className="tabular">
                  {formatMoney(b.spentMinor, currency)} of {formatMoney(b.limitMinor, currency)}
                </span>
                <BudgetStateTag state={b.state} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
