import type { Metadata } from "next";
import { ArrowDownToLine, CalendarRange, ChartColumnBig, CreditCard, Divide, FileText, ReceiptText, Sigma, Tags } from "lucide-react";
import { BarList } from "@/components/dashboard/bar-list";
import { MetricStrip, type Metric } from "@/components/dashboard/metric-strip";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { ReportExtremes } from "@/components/reports/report-extremes";
import { ReportFilterBar } from "@/components/reports/report-filter-bar";
import { ReportTransactions } from "@/components/reports/report-transactions";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone, toISODate } from "@/lib/dates";
import { paymentMethodLabel } from "@/lib/expense-options";
import { formatLongDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { parseReportFilters, REPORT_PRESETS, serializeReportFilters } from "@/lib/report-query";
import { requireUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/categories";
import { db } from "@/server/db";
import { getReport } from "@/server/reports";

export const metadata: Metadata = { title: "Reports" };

const TRANSACTIONS_SHOWN = 100;

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const user = await requireUser();
  const today = todayInTimeZone(appTimeZone());
  const todayIso = toISODate(today);
  const filters = parseReportFilters(await searchParams, today);
  const [report, categories] = await Promise.all([
    getReport(db, user.id, filters, { transactions: TRANSACTIONS_SHOWN }),
    listCategoriesForUser(db, user.id),
  ]);

  const currency = user.currency;
  const money = (minor: number) => formatMoney(minor, currency);
  const { summary } = report;
  const qs = serializeReportFilters(report.filters);
  const exportHref = (format: "csv" | "pdf") => `/api/reports/export?format=${format}${qs ? `&${qs}` : ""}`;

  const presetLabel = REPORT_PRESETS.find((p) => p.value === filters.preset)?.label ?? "Custom range";
  const period = `${formatLongDate(filters.from)} – ${formatLongDate(filters.to)}`;
  const scope = [
    report.categoryName ?? "all categories",
    filters.method ? paymentMethodLabel(filters.method) : "all payment methods",
  ].join(", ");
  const hasData = summary.count > 0;

  // Link through to the matching expenses, with the same filters applied.
  const expensesQs = new URLSearchParams({ from: filters.from, to: filters.to });
  if (report.categoryName && filters.category) expensesQs.set("category", filters.category);
  if (filters.method) expensesQs.set("method", filters.method);

  const metrics: Metric[] = [
    {
      label: "Total spent",
      value: money(summary.totalMinor),
      icon: <Sigma />,
      caption: `Across ${summary.days} ${summary.days === 1 ? "day" : "days"}`,
    },
    {
      label: "Transactions",
      value: summary.count.toLocaleString("en-US"),
      icon: <ReceiptText />,
      caption: hasData ? `${report.byCategory.length} ${report.byCategory.length === 1 ? "category" : "categories"} used` : "None in this period",
    },
    {
      label: "Average per expense",
      value: hasData ? money(summary.averageMinor) : null,
      icon: <Divide />,
      caption: hasData ? "Total divided by transactions" : "Needs at least one expense",
    },
    {
      label: "Average per day",
      value: hasData ? money(summary.perDayMinor) : null,
      icon: <CalendarRange />,
      caption: hasData ? "Including days with no spending" : "Needs at least one expense",
    },
  ];

  // The month still in progress is marked "to date" only when the report runs up to today.
  const currentMonth = filters.to === todayIso ? todayIso.slice(0, 7) : "";
  const monthCount = report.monthly.length;

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div>
        <PageHeader
          eyebrow={presetLabel}
          title="Reports"
          description="Analyse your spending over any period, then download it as CSV or PDF."
          actions={
            <>
              <a href={exportHref("csv")} download className={buttonStyles({ variant: "secondary" })}>
                <ArrowDownToLine className="size-4" aria-hidden="true" />
                Download CSV
              </a>
              <a href={exportHref("pdf")} download className={buttonStyles()}>
                <FileText className="size-4" aria-hidden="true" />
                Download PDF
              </a>
            </>
          }
        />
        <ReportFilterBar
          key={qs}
          filters={report.filters}
          today={todayIso}
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        />
        <p className="mt-3 text-[13px] text-muted" aria-live="polite">
          Showing <span className="font-medium text-ink-2">{period}</span> for {scope}.
        </p>
      </div>

      <MetricStrip metrics={metrics} />

      <div className="grid gap-6 lg:grid-cols-3">
        <TrendChart
          data={report.monthly}
          currency={currency}
          currentMonth={currentMonth}
          title="Monthly trend"
          description={`Spending per calendar month, ${monthCount} ${monthCount === 1 ? "month" : "months"} in range`}
        />
        <ReportExtremes highest={report.highest} lowest={report.lowest} currency={currency} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="By category" description="Share of the total for each category" />
          {report.byCategory.length === 0 ? (
            <EmptyState compact icon={<Tags />} title="Nothing to break down" description="No expenses match these filters." className="pb-10" />
          ) : (
            <div className="px-5 pb-6 pt-5 sm:px-6">
              <BarList
                label="Spending by category"
                total={summary.totalMinor}
                items={report.byCategory.map((c) => ({
                  key: c.id,
                  label: c.name,
                  hint: `${c.count} ${c.count === 1 ? "expense" : "expenses"}`,
                  value: c.totalMinor,
                  valueLabel: money(c.totalMinor),
                  swatch: c.color,
                }))}
              />
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="By payment method" description="How the total was paid" />
          {report.byMethod.length === 0 ? (
            <EmptyState compact icon={<CreditCard />} title="No payments to show" description="No expenses match these filters." className="pb-10" />
          ) : (
            <div className="px-5 pb-6 pt-5 sm:px-6">
              <BarList
                label="Spending by payment method"
                total={summary.totalMinor}
                items={report.byMethod.map((m) => ({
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

      <ReportTransactions
        rows={report.transactions}
        total={summary.count}
        currency={currency}
        expensesHref={`/expenses?${expensesQs.toString()}`}
      />

      <p className="flex items-start gap-2 text-xs leading-relaxed text-faint">
        <ChartColumnBig className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Dates are inclusive. The daily average spreads the total over every day in the range. Exports contain only your own
        expenses and follow the filters above; a file can hold up to 10,000 expenses.
      </p>
    </div>
  );
}
