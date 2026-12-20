import { ReceiptText } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableMessageRow, TableRow } from "@/components/ui/table";
import { paymentMethodLabel } from "@/lib/expense-options";
import { formatShortDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { QuickAddButton } from "@/components/expenses/quick-add";

type Row = {
  id: string;
  title: string;
  amountMinor: number;
  date: Date;
  paymentMethod: string;
  category: { name: string; color: string };
};

export function RecentTransactions({ rows, currency }: { rows: Row[]; currency: string }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title="Recent transactions"
        description="Your latest expenses, newest first"
        action={
          rows.length > 0 ? (
            <ButtonLink href="/expenses" variant="ghost" size="sm">
              View all
            </ButtonLink>
          ) : undefined
        }
      />
      <div className="mt-4 border-t border-line">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>Expense</TableHeaderCell>
              <TableHeaderCell className="hidden sm:table-cell">Category</TableHeaderCell>
              <TableHeaderCell className="hidden md:table-cell">Paid with</TableHeaderCell>
              <TableHeaderCell numeric>Amount</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableMessageRow colSpan={4}>
                <EmptyState
                  compact
                  icon={<ReceiptText />}
                  title="No transactions yet"
                  description="Expenses you record will be listed here, newest first."
                  action={<QuickAddButton size="sm" variant="secondary" />}
                />
              </TableMessageRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <p className="max-w-[16rem] truncate font-medium text-ink">{r.title}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatShortDate(r.date)}
                      <span className="sm:hidden"> · {r.category.name}</span>
                    </p>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: r.category.color }} />
                      {r.category.name}
                    </span>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap md:table-cell">{paymentMethodLabel(r.paymentMethod)}</TableCell>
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
