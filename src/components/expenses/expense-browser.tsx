"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  ExternalLink,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  SearchX,
  SlidersHorizontal,
  Trash,
  X,
} from "lucide-react";
import { deleteExpenseAction } from "@/actions/expenses";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/expense-options";
import {
  activeFilterCount,
  EMPTY_EXPENSE_QUERY,
  EXPENSE_SORTS,
  hasAnyFilter,
  PAGE_SIZES,
  serializeExpenseQuery,
  type ExpenseQuery,
} from "@/lib/expense-query";
import { formatShortDate } from "@/lib/format";
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { EditableExpense } from "./expense-form-dialog";
import { QuickAddButton, useQuickAdd } from "./quick-add";

export type BrowserRow = EditableExpense & { category: { id: string; name: string; color: string } };

type Props = {
  query: ExpenseQuery;
  rows: BrowserRow[];
  total: number;
  totalMinor: number;
  pageCount: number;
  hasAnyExpenses: boolean;
  categories: { id: string; name: string }[];
  currency: string;
  today: string;
};

/** Search, filter, sort and page through the user's expenses. All state lives in the URL. */
export function ExpenseBrowser({ query, rows, total, totalMinor, pageCount, hasAnyExpenses, categories, currency, today }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const filterCount = activeFilterCount(query);
  const [showFilters, setShowFilters] = useState(filterCount > 0);
  const { openEdit } = useQuickAdd();
  const [deleting, setDeleting] = useState<BrowserRow | null>(null);

  const navigate = (next: Partial<ExpenseQuery>, keepPage = false) => {
    const merged = { ...query, ...next, page: keepPage ? (next.page ?? query.page) : 1 };
    startTransition(() => router.replace(`/expenses${serializeExpenseQuery(merged)}`, { scroll: false }));
  };

  const filtered = hasAnyFilter(query);
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "Category";
  const firstShown = total === 0 ? 0 : (query.page - 1) * query.size + 1;
  const lastShown = Math.min(query.page * query.size, total);

  if (!hasAnyExpenses) {
    return (
      <Card className="mt-8">
        <EmptyState
          icon={<ReceiptText />}
          title="No expenses yet"
          description="Record what you spend and it will be listed here, ready to search, filter and sort."
          action={<QuickAddButton leadingIcon={<Plus className="size-4" aria-hidden="true" />} />}
        />
      </Card>
    );
  }

  const chips: { key: keyof ExpenseQuery; label: string }[] = [];
  if (query.category) chips.push({ key: "category", label: categoryName(query.category) });
  if (query.method) chips.push({ key: "method", label: paymentMethodLabel(query.method) });
  if (query.from) chips.push({ key: "from", label: `From ${formatShortDate(query.from)}` });
  if (query.to) chips.push({ key: "to", label: `Until ${formatShortDate(query.to)}` });
  if (query.min) chips.push({ key: "min", label: `At least ${formatMoney(parseAmountToMinor(query.min) ?? 0, currency)}` });
  if (query.max) chips.push({ key: "max", label: `At most ${formatMoney(parseAmountToMinor(query.max) ?? 0, currency)}` });

  return (
    <div className="mt-8 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBox value={query.q} onSearch={(q) => navigate({ q })} />
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="expense-filters"
            leadingIcon={<SlidersHorizontal className="size-4" aria-hidden="true" />}
            className="flex-1 sm:flex-none"
          >
            Filters
            {filterCount > 0 && (
              <span className="tabular ml-0.5 rounded-full bg-pine-800 px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                {filterCount}
              </span>
            )}
          </Button>
          <div className="flex-1 sm:w-48 sm:flex-none">
            <label htmlFor="expense-sort" className="sr-only">
              Sort by
            </label>
            <Select
              id="expense-sort"
              value={query.sort}
              onChange={(e) => navigate({ sort: e.target.value as ExpenseQuery["sort"] })}
              options={EXPENSE_SORTS.map((s) => ({ value: s.value, label: s.label }))}
            />
          </div>
        </div>
      </div>

      {showFilters && (
        <FilterPanel
          query={query}
          categories={categories}
          currency={currency}
          today={today}
          onChange={(next) => navigate(next)}
          onClear={() => navigate({ ...EMPTY_EXPENSE_QUERY, q: query.q, sort: query.sort, size: query.size })}
        />
      )}

      {chips.length > 0 && (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button
                type="button"
                onClick={() => navigate({ [chip.key]: "" })}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface pl-3 pr-2 text-[13px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                {chip.label}
                <X className="size-3.5 text-muted" aria-hidden="true" />
                <span className="sr-only">Remove filter</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Results */}
      <Card aria-busy={isPending} className={cn("overflow-hidden transition-opacity", isPending && "opacity-60")}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-3.5 sm:px-6">
          <p className="text-sm text-ink-2" role="status">
            <span className="tabular font-semibold text-ink">{total.toLocaleString("en-US")}</span>{" "}
            {total === 1 ? "expense" : "expenses"}
            {filtered ? " match" + (total === 1 ? "es" : "") : ""}
          </p>
          <p className="text-sm text-muted">
            Total <span className="tabular font-semibold text-ink">{formatMoney(totalMinor, currency)}</span>
          </p>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            compact
            icon={<SearchX />}
            title="No expenses match"
            description="Try a different search, or remove some filters."
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate({ ...EMPTY_EXPENSE_QUERY, size: query.size })}>
                Clear search and filters
              </Button>
            }
          />
        ) : (
          <>
            {/* Tablet and desktop */}
            <div className="hidden md:block">
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>Expense</TableHeaderCell>
                    <TableHeaderCell>Category</TableHeaderCell>
                    <TableHeaderCell className="hidden lg:table-cell">Paid with</TableHeaderCell>
                    <TableHeaderCell numeric>Amount</TableHeaderCell>
                    <TableHeaderCell className="w-12">
                      <span className="sr-only">Actions</span>
                    </TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="group max-w-[22rem] text-left focus-visible:outline-none"
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-ink group-hover:underline group-focus-visible:underline">
                              {row.title}
                            </span>
                            {row.receipt && (
                              <Paperclip className="size-3.5 shrink-0 text-muted" aria-label="Has a receipt" />
                            )}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {formatShortDate(row.date)}
                            {row.notes && <span className="hidden xl:inline"> · {truncate(row.notes, 60)}</span>}
                          </span>
                        </button>
                      </TableCell>
                      <TableCell>
                        <CategoryLabel category={row.category} />
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap lg:table-cell">{paymentMethodLabel(row.paymentMethod)}</TableCell>
                      <TableCell numeric>{formatMoney(row.amountMinor, currency)}</TableCell>
                      <TableCell className="py-2">
                        <RowMenu row={row} onEdit={() => openEdit(row)} onDelete={() => setDeleting(row)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Phones */}
            <ul className="divide-y divide-line/80 md:hidden">
              {rows.map((row) => (
                <li key={row.id} className="flex items-start gap-3 px-5 py-3.5">
                  <button type="button" onClick={() => openEdit(row)} className="min-w-0 flex-1 text-left focus-visible:outline-none">
                    <span className="flex items-start justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium text-ink">{row.title}</span>
                        {row.receipt && <Paperclip className="size-3.5 shrink-0 text-muted" aria-label="Has a receipt" />}
                      </span>
                      <span className="tabular shrink-0 font-medium text-ink">{formatMoney(row.amountMinor, currency)}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                      <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: row.category.color }} />
                      {row.category.name}
                      <span aria-hidden="true">·</span>
                      {formatShortDate(row.date)}
                      <span aria-hidden="true">·</span>
                      {paymentMethodLabel(row.paymentMethod)}
                    </span>
                  </button>
                  <RowMenu row={row} onEdit={() => openEdit(row)} onDelete={() => setDeleting(row)} />
                </li>
              ))}
            </ul>
          </>
        )}

        {total > 0 && (
          <Pagination
            page={query.page}
            pageCount={pageCount}
            size={query.size}
            firstShown={firstShown}
            lastShown={lastShown}
            total={total}
            onPage={(page) => {
              navigate({ page }, true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onSize={(size) => navigate({ size })}
          />
        )}
      </Card>

      {deleting && <DeleteExpense row={deleting} currency={currency} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function truncate(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function CategoryLabel({ category }: { category: { name: string; color: string } }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: category.color }} />
      {category.name}
    </span>
  );
}

function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow the URL when it changes from elsewhere (e.g. "Clear search and filters").
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }

  const schedule = (next: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearch(next.trim()), 350);
  };

  return (
    <form
      role="search"
      className="flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (timer.current) clearTimeout(timer.current);
        onSearch(text.trim());
      }}
    >
      <label htmlFor="expense-search" className="sr-only">
        Search expenses
      </label>
      <Input
        id="expense-search"
        type="search"
        value={text}
        maxLength={100}
        placeholder="Search titles and notes"
        leadingIcon={<Search />}
        onChange={(e) => {
          setText(e.target.value);
          schedule(e.target.value);
        }}
      />
    </form>
  );
}

function FilterPanel({
  query,
  categories,
  currency,
  today,
  onChange,
  onClear,
}: {
  query: ExpenseQuery;
  categories: { id: string; name: string }[];
  currency: string;
  today: string;
  onChange: (next: Partial<ExpenseQuery>) => void;
  onClear: () => void;
}) {
  const amountProps = (key: "min" | "max") => ({
    defaultValue: query[key],
    inputMode: "decimal" as const,
    placeholder: key === "min" ? "0.00" : "Any",
    className: "tabular",
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      const v = e.target.value.trim();
      if (v !== query[key]) onChange({ [key]: v });
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.currentTarget.blur();
      }
    },
  });

  return (
    <Card id="expense-filters" className="px-5 pb-5 pt-4 sm:px-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold text-ink">Filter expenses</h2>
        <Button variant="ghost" size="sm" onClick={onClear} disabled={activeFilterCount(query) === 0} className="-mr-2">
          Clear filters
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.1fr)]">
        <Field label="Category">
          <Select
            value={query.category}
            onChange={(e) => onChange({ category: e.target.value })}
            options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </Field>
        <Field label="Payment method">
          <Select
            value={query.method}
            onChange={(e) => onChange({ method: e.target.value as ExpenseQuery["method"] })}
            options={[{ value: "", label: "Any method" }, ...PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))]}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" max={today} value={query.from} onChange={(e) => onChange({ from: e.target.value })} />
          </Field>
          <Field label="To">
            <Input type="date" max={today} value={query.to} onChange={(e) => onChange({ to: e.target.value })} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Min amount (${currency})`}>
            <Input key={`min:${query.min}`} {...amountProps("min")} />
          </Field>
          <Field label={`Max amount (${currency})`}>
            <Input key={`max:${query.max}`} {...amountProps("max")} />
          </Field>
        </div>
      </div>
    </Card>
  );
}

function RowMenu({ row, onEdit, onDelete }: { row: BrowserRow; onEdit: () => void; onDelete: () => void }) {
  return (
    <Dropdown
      label={`Actions for ${row.title}`}
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Ellipsis className="size-4" aria-hidden="true" />
          <span className="sr-only">Actions for {row.title}</span>
        </button>
      )}
    >
      <DropdownItem icon={<Pencil aria-hidden="true" />} onSelect={onEdit}>
        Edit
      </DropdownItem>
      {row.receipt && (
        <DropdownItem
          icon={<ExternalLink aria-hidden="true" />}
          onSelect={() => window.open(`/api/receipts/${row.id}`, "_blank", "noopener,noreferrer")}
        >
          View receipt
        </DropdownItem>
      )}
      <DropdownSeparator />
      <DropdownItem icon={<Trash aria-hidden="true" />} tone="danger" onSelect={onDelete}>
        Delete
      </DropdownItem>
    </Dropdown>
  );
}

function DeleteExpense({ row, currency, onClose }: { row: BrowserRow; currency: string; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await deleteExpenseAction(row.id);
      if (result.ok) {
        toast({ tone: "success", title: "Expense deleted", description: row.title });
        onClose();
        router.refresh();
        return;
      }
      setError(result.error ?? "The expense could not be deleted.");
    } catch {
      setError("The expense could not be deleted. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <ConfirmDialog
      title="Delete this expense?"
      description="This can’t be undone."
      confirmLabel="Delete expense"
      pending={pending}
      error={error}
      onConfirm={confirm}
      onClose={onClose}
    >
      <div className="rounded-xl border border-line bg-paper/60 px-4 py-3">
        <p className="flex items-baseline justify-between gap-3">
          <span className="truncate font-medium text-ink">{row.title}</span>
          <span className="tabular shrink-0 font-medium text-ink">{formatMoney(row.amountMinor, currency)}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {row.category.name} · {formatShortDate(row.date)}
        </p>
      </div>
      {row.receipt && <p>The attached receipt ({row.receipt.name}) will be deleted too.</p>}
    </ConfirmDialog>
  );
}

function Pagination({
  page,
  pageCount,
  size,
  firstShown,
  lastShown,
  total,
  onPage,
  onSize,
}: {
  page: number;
  pageCount: number;
  size: number;
  firstShown: number;
  lastShown: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
}) {
  const pages = pageWindow(page, pageCount);
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-3 border-t border-line bg-paper/50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span className="tabular">
          {firstShown}–{lastShown} of {total.toLocaleString("en-US")}
        </span>
        <span aria-hidden="true" className="h-4 w-px bg-line" />
        <label htmlFor="expense-page-size">Per page</label>
        <div className="w-[4.5rem]">
          <Select
            id="expense-page-size"
            value={String(size)}
            onChange={(e) => onSize(Number(e.target.value))}
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
            className="h-8"
          />
        </div>
      </div>
      {pageCount > 1 && (
        <div className="flex items-center gap-1">
          <PageButton label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </PageButton>
          {pages.map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted">
                …
              </span>
            ) : (
              <PageButton key={p} label={`Page ${p}`} current={p === page} onClick={() => onPage(p)}>
                {p}
              </PageButton>
            ),
          )}
          <PageButton label="Next page" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </PageButton>
        </div>
      )}
    </nav>
  );
}

function PageButton({
  children,
  label,
  current,
  disabled,
  onClick,
}: {
  children: ReactNode;
  label: string;
  current?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? "page" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "tabular flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-[13px] font-medium transition-colors",
        "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:pointer-events-none disabled:opacity-40",
        current ? "bg-pine-800 text-white" : "text-ink-2 hover:bg-paper-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Page numbers to show: first, last, and a window around the current page, with gaps as null. */
export function pageWindow(page: number, pageCount: number): (number | null)[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const set = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...set].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  for (const p of sorted) {
    const prev = out[out.length - 1];
    if (typeof prev === "number" && p - prev > 1) out.push(null);
    out.push(p);
  }
  return out;
}
