"use client";

import Link from "next/link";
import { CalendarClock, CircleCheck, CircleExclamationPoint, Pause, PiggyBank, TriangleExclamationPoint } from "lucide-react";
import { BudgetMeter, BudgetStateTag } from "@/components/dashboard/budget-meter";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PERIOD_LABELS } from "@/lib/budget";
import { formatDateRange, formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BudgetSummary } from "@/server/budgets";
import { BudgetActions } from "./budget-actions";
import { NewBudgetButton } from "./new-budget-button";

type Props = {
  budgets: BudgetSummary[];
  categories: { id: string; name: string }[];
  currency: string;
  defaultStart: string;
};

export function BudgetBoard({ budgets, categories, currency, defaultStart }: Props) {
  const running = budgets.filter((b) => b.lifecycle === "running" && b.progress);
  const others = budgets.filter((b) => !(b.lifecycle === "running" && b.progress));
  const count = (state: string) => running.filter((b) => b.progress?.state === state).length;

  const newButton = <NewBudgetButton categories={categories} currency={currency} defaultStart={defaultStart} />;

  if (budgets.length === 0) {
    return (
      <Card className="mt-8">
          <EmptyState
            icon={<PiggyBank />}
            title="No budgets yet"
            description="A budget sets a limit for a day, a week or a month, for all your spending or a single category. Progress updates as you add expenses."
            action={newButton}
          />
        </Card>
    );
  }

  return (
    <>
      <section aria-label="Budget status" className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-[var(--shadow-card)] lg:grid-cols-4">
        <StatusTile label="Running now" value={running.length} icon={<CalendarClock aria-hidden="true" />} />
        <StatusTile label="On track" value={count("on_track")} icon={<CircleCheck aria-hidden="true" />} tone="text-positive" />
        <StatusTile label="Nearly used" value={count("warning")} icon={<TriangleExclamationPoint aria-hidden="true" />} tone="text-warning" />
        <StatusTile label="Over the limit" value={count("exceeded")} icon={<CircleExclamationPoint aria-hidden="true" />} tone="text-danger" />
      </section>

      {running.length > 0 && (
        <section aria-labelledby="running-heading" className="mt-8">
          <h2 id="running-heading" className="mb-3 text-[15px] font-semibold text-ink">
            Running now
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {running.map((b) => (
              <li key={b.id}>
                <BudgetCard budget={b} categories={categories} currency={currency} defaultStart={defaultStart} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <Card className="mt-8">
          <CardHeader title="Scheduled, paused and ended" description="Budgets that aren’t tracking spending today." />
          <ul className="mt-4 divide-y divide-line/80 border-t border-line">
            {others.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`/budgets/${b.id}`} className="truncate text-sm font-medium text-ink hover:underline">
                      {b.name}
                    </Link>
                    <LifecycleBadge budget={b} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    <CoverageText budget={b} /> · {formatMoney(b.limitMinor, currency)} {PERIOD_LABELS[b.period].per}
                  </p>
                </div>
                <BudgetActions
                  budget={b}
                  categories={categories}
                  currency={currency}
                  defaultStart={defaultStart}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="mt-8 text-xs leading-relaxed text-muted">
        Each budget counts your expenses dated within its current period, and only that category for category budgets.
        Every expense falls in exactly one period, and two budgets of the same kind can’t cover the same days, so nothing
        is counted twice. A category budget is also part of your overall spending, so the two are tracked separately and
        never added together.
      </p>
    </>
  );
}

function StatusTile({ label, value, icon, tone }: { label: string; value: number; icon: React.ReactNode; tone?: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <p className={cn("flex items-center gap-1.5 text-[13px] text-muted [&_svg]:size-3.5", tone)}>
        {icon}
        <span className="text-muted">{label}</span>
      </p>
      <p className="tabular mt-1.5 font-display text-[28px] font-medium leading-none text-ink">{value}</p>
    </div>
  );
}

export function CoverageText({ budget }: { budget: Pick<BudgetSummary, "scope" | "category" | "period"> }) {
  return (
    <>
      {budget.scope === "OVERALL" ? (
        "All spending"
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: budget.category?.color }} />
          {budget.category?.name ?? "Category"}
        </span>
      )}{" "}
      · {PERIOD_LABELS[budget.period].adjective}
    </>
  );
}

export function LifecycleBadge({ budget }: { budget: BudgetSummary }) {
  switch (budget.lifecycle) {
    case "scheduled":
      return <Badge tone="info">Starts {formatShortDate(budget.startDate)}</Badge>;
    case "paused":
      return (
        <Badge tone="neutral">
          <Pause aria-hidden="true" className="size-3" />
          Paused
        </Badge>
      );
    case "ended":
      return <Badge tone="neutral">Ended {budget.endDate ? formatShortDate(budget.endDate) : ""}</Badge>;
    default:
      return null;
  }
}

function BudgetCard({
  budget,
  categories,
  currency,
  defaultStart,
}: {
  budget: BudgetSummary;
  categories: { id: string; name: string }[];
  currency: string;
  defaultStart: string;
}) {
  const p = budget.progress!;
  const over = p.remainingMinor < 0;
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start gap-3 px-5 pt-5 sm:px-6">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-ink">
            <Link href={`/budgets/${budget.id}`} className="hover:underline">
              {budget.name}
            </Link>
          </h3>
          <p className="mt-0.5 text-[13px] text-muted">
            <CoverageText budget={budget} />
          </p>
        </div>
        <BudgetActions budget={budget} categories={categories} currency={currency} defaultStart={defaultStart} />
      </div>

      <div className="px-5 pb-5 pt-4 sm:px-6">
        <div className="flex items-end justify-between gap-3">
          <p className="min-w-0">
            <span className="tabular block font-display text-[26px] font-medium leading-none text-ink">
              {formatMoney(p.spentMinor, currency)}
            </span>
            <span className="mt-1 block text-[13px] text-muted">
              spent of {formatMoney(budget.limitMinor, currency)}
            </span>
          </p>
          <p className="tabular shrink-0 text-right text-[15px] font-semibold text-ink">{Math.round(p.percent)}%</p>
        </div>
        <div className="mt-3">
          <BudgetMeter percent={p.percent} state={p.state} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <BudgetStateTag state={p.state} />
          <span className={cn("tabular text-[13px] font-medium", over ? "text-danger" : "text-ink-2")}>
            {formatMoney(Math.abs(p.remainingMinor), currency)} {over ? "over" : "left"}
          </span>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 rounded-b-2xl border-t border-line bg-paper/60 px-5 py-2.5 text-xs text-muted sm:px-6">
        <span>
          {formatDateRange(p.periodStart, p.periodLast)}
        </span>
        <span>
          {p.daysLeft <= 1 ? "Last day" : `${p.daysLeft} days left`}
        </span>
      </div>
    </Card>
  );
}
