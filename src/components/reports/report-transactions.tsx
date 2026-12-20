import { ReceiptText } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableMessageRow, TableRow } from "@/components/ui/table";
import { paymentMethodLabel } from "@/lib/expense-options";
import { formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { ReportExpense } from "@/server/reports";

/** The report's transactions, newest first. Long reports show the first rows and link to the full list. */
export function ReportTransactions({
  rows,
  total,
  currency,
  expensesHref,
}: {
  rows: ReportExpense[];
  total: number;
  currency: string;
  expensesHref: string;
}) {
  const truncated = total > rows.length;
  return (
    <Card>
      <CardHeader
        title="Transactions"
        description={
          truncated
            ? `The newest ${rows.length} of ${total.toLocaleString("en-US")} expenses. Downloads include all of them.`
            : `${total.toLocaleString("en-US")} ${total === 1 ? "expense" : "expenses"}, newest first`
        }
        action={
          total > 0 ? (
            <ButtonLink href={expensesHref} variant="ghost" size="sm">
              Open in Expenses
            </ButtonLink>
          ) : undefined
        }
      />
      <div className="mt-4 border-t border-line">
        <Table>
          <caption className="sr-only">Transactions in this report</caption>
          <TableHead>
            <tr>
              <TableHeaderCell>Date</TableHeaderCell>
              <TableHeaderCell>Expense</TableHeaderCell>
              <TableHeaderCell className="hidden md:table-cell">Category</TableHeaderCell>
              <TableHeaderCell className="hidden lg:table-cell">Paid with</TableHeaderCell>
              <TableHeaderCell numeric>Amount</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableMessageRow colSpan={5}>
                <EmptyState
                  compact
                  icon={<ReceiptText />}
                  title="No expenses match"
                  description="Try a longer date range, or clear the category or payment method filter."
                />
              </TableMessageRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-muted">{formatShortDate(r.date)}</TableCell>
                  <TableCell>
                    <p className="max-w-[18rem] truncate font-medium text-ink">{r.title}</p>
                    <p className="mt-0.5 text-xs text-muted md:hidden">
                      {r.category.name} · {paymentMethodLabel(r.paymentMethod)}
                    </p>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: r.category.color }} />
                      {r.category.name}
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap lg:table-cell">{paymentMethodLabel(r.paymentMethod)}</TableCell>
                  <TableCell numeric>{formatMoney(r.amountMinor, currency)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
