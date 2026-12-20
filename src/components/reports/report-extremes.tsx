import { ArrowDownToDot, ArrowUpToLine, Scale } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { paymentMethodLabel } from "@/lib/expense-options";
import { formatLongDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { ReportExpense } from "@/server/reports";

/** The single highest and lowest expense in the report. */
export function ReportExtremes({
  highest,
  lowest,
  currency,
}: {
  highest: ReportExpense | null;
  lowest: ReportExpense | null;
  currency: string;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Highest and lowest" description="The largest and smallest single expenses" />
      {!highest || !lowest ? (
        <EmptyState compact icon={<Scale />} title="Nothing to compare" description="No expenses match these filters." className="pb-10" />
      ) : (
        <div className="mt-4 flex flex-1 flex-col divide-y divide-line border-t border-line">
          <dl className="contents">
            <Extreme label="Highest expense" icon={<ArrowUpToLine />} expense={highest} currency={currency} />
            {lowest.id !== highest.id && <Extreme label="Lowest expense" icon={<ArrowDownToDot />} expense={lowest} currency={currency} />}
          </dl>
          {lowest.id === highest.id && (
            <p className="px-5 py-4 text-[13px] text-muted sm:px-6">Only one expense matches, so it is both the highest and the lowest.</p>
          )}
        </div>
      )}
    </Card>
  );
}

function Extreme({ label, icon, expense, currency }: { label: string; icon: React.ReactNode; expense: ReportExpense; currency: string }) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-2 px-5 py-5 sm:px-6">
      <dt className="flex items-center gap-2 text-[13px] font-medium text-muted">
        <span aria-hidden="true" className="text-faint [&_svg]:size-4">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="flex flex-col gap-1.5">
        <span className="tabular font-display text-[26px] leading-none tracking-[-0.02em] text-ink">
          {formatMoney(expense.amountMinor, currency)}
        </span>
        <span className="truncate text-sm font-medium text-ink-2">{expense.title}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{formatLongDate(expense.date)}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: expense.category.color }} />
            {expense.category.name}
          </span>
          <span aria-hidden="true">·</span>
          <span>{paymentMethodLabel(expense.paymentMethod)}</span>
        </span>
      </dd>
    </div>
  );
}
