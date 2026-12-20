import type { Metadata } from "next";
import { CalendarDays, ChartColumnBig, CreditCard, Plus, ReceiptText, Tags, Wallet } from "lucide-react";
import { ActiveBudgets } from "@/components/dashboard/active-budgets";
import { BarList } from "@/components/dashboard/bar-list";
import { BudgetConsumption } from "@/components/dashboard/budget-consumption";
import { BudgetMeter } from "@/components/dashboard/budget-meter";
import { BudgetWarnings } from "@/components/dashboard/budget-warnings";
import { MetricStrip, SpendingDelta, type Metric } from "@/components/dashboard/metric-strip";
import { RecentNotifications } from "@/components/dashboard/recent-notifications";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { SetupSteps } from "@/components/dashboard/setup-steps";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { QuickAddButton } from "@/components/expenses/quick-add";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone, toISODate } from "@/lib/dates";
import { formatLongDate, formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/server/auth/session";
import { getDashboardData } from "@/server/dashboard";
import { syncNotificationsIfStale } from "@/server/notifications";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Dashboard" };

const MAX_CATEGORY_ROWS = 6;

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayInTimeZone(appTimeZone());
  // Catch alerts and milestones that became due since the last change (e.g. a period that just ended).
  // Shared with the layout and limited to once a minute, so browsing stays fast.
  await syncNotificationsIfStale(db, user.id, today);
  const data = await getDashboardData(db, user.id, today);
  const { summary } = data;
  const currency = user.currency;
  const money = (minor: number) => formatMoney(minor, currency);
  const firstName = user.name.split(" ")[0];
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(today);

  const budget = summary.monthlyBudget;
  const metrics: Metric[] = [
    {
      label: `Spent in ${monthName}`,
      value: money(summary.monthTotalMinor),
      icon: <CalendarDays />,
      caption: <SpendingDelta pct={summary.monthChangePct} comparison="this point last month" />,
    },
    {
      label: "Spent this week",
      value: money(summary.weekTotalMinor),
      icon: <ReceiptText />,
      caption: <SpendingDelta pct={summary.weekChangePct} comparison="this point last week" />,
    },
    budget
      ? {
          label: budget.remainingMinor < 0 ? "Over monthly budget" : "Remaining budget",
          value: money(Math.abs(budget.remainingMinor)),
          icon: <Wallet />,
          extra: <BudgetMeter percent={budget.percent} state={budget.state} size="sm" />,
          caption: (
            <span className="tabular">
              {Math.round(budget.percent)}% of {money(budget.limitMinor)} used
            </span>
          ),
        }
      : {
          label: "Remaining budget",
          value: null,
          icon: <Wallet />,
          caption: "No overall monthly budget yet",
        },
    {
      label: "Transactions",
      value: String(summary.monthCount),
      icon: <ChartColumnBig />,
      caption: `In ${monthName}, ${summary.weekCount} this week`,
    },
  ];

  const topCategories = data.byCategory.slice(0, MAX_CATEGORY_ROWS);
  const rest = data.byCategory.slice(MAX_CATEGORY_ROWS);
  const categoryItems = [
    ...topCategories.map((c) => ({ key: c.categoryId, label: c.name, value: c.totalMinor, valueLabel: money(c.totalMinor), swatch: c.color })),
    ...(rest.length
      ? [
          {
            key: "rest",
            label: `${rest.length} other ${rest.length === 1 ? "category" : "categories"}`,
            value: rest.reduce((s, c) => s + c.totalMinor, 0),
            valueLabel: money(rest.reduce((s, c) => s + c.totalMinor, 0)),
          },
        ]
      : []),
  ];

  const showSetup = !data.onboarding.hasExpenses || !data.onboarding.hasBudgets;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow={formatLongDate(today)}
        title={`Welcome, ${firstName}`}
        description="Your spending, budgets and alerts in one place."
        actions={
          <>
            <ButtonLink href="/reports" variant="secondary" leadingIcon={<ChartColumnBig className="size-4" aria-hidden="true" />}>
              Reports
            </ButtonLink>
            <QuickAddButton leadingIcon={<Plus className="size-4" aria-hidden="true" />} />
          </>
        }
      />

      <BudgetWarnings warnings={data.warnings} currency={currency} />

      {showSetup && <SetupSteps {...data.onboarding} />}

      <MetricStrip metrics={metrics} />

      <div className="grid gap-6 lg:grid-cols-3">
        <TrendChart data={data.trend} currency={currency} currentMonth={toISODate(today).slice(0, 7)} />
        <Card>
          <CardHeader title="By category" description={`Where your money went in ${monthName}`} />
          {categoryItems.length === 0 ? (
            <EmptyState compact icon={<Tags />} title="Nothing to break down" description={`No expenses recorded in ${monthName} yet.`} className="pb-10" />
          ) : (
            <div className="px-5 pb-6 pt-5 sm:px-6">
              <BarList label={`Spending by category in ${monthName}`} items={categoryItems} total={summary.monthTotalMinor} />
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <BudgetConsumption budgets={data.budgets} currency={currency} />
        <Card>
          <CardHeader title="Payment methods" description={`How you paid in ${monthName}`} />
          {data.byPaymentMethod.length === 0 ? (
            <EmptyState compact icon={<CreditCard />} title="No payments yet" description={`No expenses recorded in ${monthName} yet.`} className="pb-10" />
          ) : (
            <div className="px-5 pb-6 pt-5 sm:px-6">
              <BarList
                label={`Spending by payment method in ${monthName}`}
                total={summary.monthTotalMinor}
                items={data.byPaymentMethod.map((m) => ({
                  key: m.method,
                  label: m.label,
                  hint: `${m.count} ${m.count === 1 ? "payment" : "payments"}`,
                  value: m.totalMinor,
                  valueLabel: money(m.totalMinor),
                }))}
              />
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <RecentTransactions rows={data.recent} currency={currency} />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-1">
          <ActiveBudgets budgets={data.budgets} currency={currency} />
          <RecentNotifications items={data.notifications} unreadCount={data.unreadCount} />
        </div>
      </div>

      <p className="text-xs text-faint">
        Weeks run Monday to Sunday. Comparisons use the same number of days in the previous period. Today is{" "}
        {formatShortDate(today)} ({appTimeZone().replace("_", " ")}).
      </p>
    </div>
  );
}
