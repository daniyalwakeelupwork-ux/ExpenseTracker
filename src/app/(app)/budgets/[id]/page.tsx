import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { BudgetActions } from "@/components/budgets/budget-actions";
import { CoverageText, LifecycleBadge } from "@/components/budgets/budget-board";
import { BudgetMeter, BudgetStateTag } from "@/components/dashboard/budget-meter";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/table";
import { PERIOD_LABELS } from "@/lib/budget";
import { appTimeZone } from "@/lib/config";
import { startOfMonth, todayInTimeZone, toISODate } from "@/lib/dates";
import { formatDateRange, formatLongDate, formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";
import { getBudgetDetail } from "@/server/budgets";
import { listCategoriesForUser } from "@/server/categories";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetDetailPage({ params }: PageProps<"/budgets/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const today = todayInTimeZone(appTimeZone());
  const [budget, categories] = await Promise.all([
    getBudgetDetail(db, user.id, id, today),
    listCategoriesForUser(db, user.id),
  ]);
  if (!budget) notFound();

  const currency = user.currency;
  const p = budget.progress;
  const over = p ? p.remainingMinor < 0 : false;
  const statusText = {
    running: "Tracking spending",
    scheduled: `Starts ${formatLongDate(budget.startDate)}`,
    paused: "Paused: not tracking or alerting",
    ended: `Ended ${budget.endDate ? formatLongDate(budget.endDate) : ""}`,
  }[budget.lifecycle];

  return (
    <>
      <Link
        href="/budgets"
        className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All budgets
      </Link>
      <PageHeader
        eyebrow={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              <CoverageText budget={budget} /> budget
            </span>
            <LifecycleBadge budget={budget} />
          </span>
        }
        title={budget.name}
        actions={
          <BudgetActions
            budget={budget}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            currency={currency}
            defaultStart={toISODate(startOfMonth(today))}
            showEditButton
            afterDeleteHref="/budgets"
          />
        }
      />

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="This period"
            description={p ? `${formatDateRange(p.periodStart, p.periodLast)} · ${p.daysLeft <= 1 ? "last day" : `${p.daysLeft} days left`}` : statusText}
          />
          {p ? (
            <div className="px-5 pb-6 pt-5 sm:px-6">
              <div className="grid grid-cols-3 gap-4">
                <Figure label="Spent" value={formatMoney(p.spentMinor, currency)} />
                <Figure
                  label={over ? "Over by" : "Remaining"}
                  value={formatMoney(Math.abs(p.remainingMinor), currency)}
                  tone={over ? "text-danger" : undefined}
                />
                <Figure label="Used" value={`${Math.round(p.percent)}%`} />
              </div>
              <div className="mt-5">
                <BudgetMeter percent={p.percent} state={p.state} />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <BudgetStateTag state={p.state} />
                  <span>
                    Limit {formatMoney(budget.limitMinor, currency)} · dashed marks at 80% and 100%
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="px-5 pb-6 pt-3 text-sm leading-relaxed text-muted sm:px-6">
              {budget.lifecycle === "paused"
                ? "This budget is paused, so it isn’t tracking this period or sending alerts. Resume it from the menu to start again."
                : budget.lifecycle === "scheduled"
                  ? "Spending will be tracked from the start date."
                  : "This budget has ended. Its past periods are shown below."}
            </p>
          )}
        </Card>

        <Card>
          <CardHeader title="Details" />
          <dl className="mt-3 divide-y divide-line/80 border-t border-line text-sm">
            <Detail term="Limit" value={`${formatMoney(budget.limitMinor, currency)} ${PERIOD_LABELS[budget.period].per}`} />
            <Detail term="Covers" value={budget.scope === "OVERALL" ? "All spending" : (budget.category?.name ?? "Category")} />
            <Detail term="Period" value={`${PERIOD_LABELS[budget.period].adjective}${budget.period === "WEEKLY" ? " (Mon–Sun)" : ""}`} />
            <Detail term="Starts" value={formatLongDate(budget.startDate)} />
            <Detail term="Ends" value={budget.endDate ? formatLongDate(budget.endDate) : "Keeps repeating"} />
            <Detail term="Status" value={statusText} />
          </dl>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader
            title="Recent periods"
            description={`Up to the last six ${PERIOD_LABELS[budget.period].noun}s, newest first`}
          />
          {budget.history.length === 0 ? (
            <p className="px-5 pb-6 pt-3 text-sm text-muted sm:px-6">No periods yet. The first one starts {formatLongDate(budget.startDate)}.</p>
          ) : (
            <div className="mt-4 border-t border-line">
              <Table aria-label="Spending in recent periods">
                <TableHead>
                  <tr>
                    <TableHeaderCell>Period</TableHeaderCell>
                    <TableHeaderCell className="hidden w-[38%] sm:table-cell">
                      <span className="sr-only">Share of limit</span>
                    </TableHeaderCell>
                    <TableHeaderCell numeric>Spent</TableHeaderCell>
                    <TableHeaderCell numeric>Used</TableHeaderCell>
                    <TableHeaderCell className="hidden md:table-cell">Status</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {budget.history.map((h) => (
                    <TableRow key={h.start}>
                      <TableCell className="whitespace-nowrap">
                        <span className="font-medium text-ink">{formatDateRange(h.start, h.last)}</span>
                        {h.current && <span className="ml-2 text-xs text-muted">Current</span>}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <BudgetMeter percent={h.percent} state={h.state} size="sm" />
                      </TableCell>
                      <TableCell numeric>{formatMoney(h.spentMinor, currency)}</TableCell>
                      <TableCell numeric>{Math.round(h.percent)}%</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <BudgetStateTag state={h.state} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader
            title={budget.countedRange && p ? "Counted this period" : "Counted in the latest period"}
            description={
              budget.countedRange
                ? `${formatDateRange(budget.countedRange.start, budget.countedRange.last)}${budget.scope === "CATEGORY" ? ` · ${budget.category?.name} only` : " · all categories"}. Each expense counts once.`
                : undefined
            }
          />
          {budget.counted.length === 0 ? (
            <EmptyState
              compact
              icon={<ReceiptText />}
              title="Nothing counted yet"
              description={
                budget.scope === "CATEGORY"
                  ? `Expenses filed under ${budget.category?.name} in this period will appear here.`
                  : "Expenses dated in this period will appear here."
              }
            />
          ) : (
            <>
              <ul className="mt-4 divide-y divide-line/80 border-t border-line">
                {budget.counted.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{e.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: e.categoryColor }} />
                        {e.categoryName} · {formatShortDate(e.date)}
                      </p>
                    </div>
                    <span className="tabular shrink-0 text-sm font-medium text-ink">{formatMoney(e.amountMinor, currency)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-3 rounded-b-2xl border-t border-line bg-paper/60 px-5 py-3 text-sm sm:px-6">
                <span className="text-muted">
                  {budget.counted.length === 50 ? "Latest 50 shown · total of all" : "Total"}
                </span>
                <span className="tabular font-semibold text-ink">{formatMoney(budget.countedTotal, currency)}</span>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted">{label}</p>
      <p className={cn("tabular mt-1 truncate font-display text-[22px] font-medium leading-tight text-ink sm:text-[26px]", tone)}>{value}</p>
    </div>
  );
}

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-2.5 sm:px-6">
      <dt className="text-muted">{term}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}
