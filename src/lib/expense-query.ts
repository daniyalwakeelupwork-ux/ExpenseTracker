import { parseDateOnly } from "@/lib/dates";
import { parseAmountToMinor } from "@/lib/money";
import { PAYMENT_METHODS, type PaymentMethodValue } from "@/lib/expense-options";

/**
 * The expense list's search, filter, sort and page state lives in the URL so
 * results can be bookmarked, shared with yourself and survive a refresh.
 * Anything malformed is dropped rather than rejected: a bad link still opens.
 */

export const EXPENSE_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "highest", label: "Highest amount" },
  { value: "lowest", label: "Lowest amount" },
  { value: "title", label: "Title A–Z" },
] as const;

export type ExpenseSort = (typeof EXPENSE_SORTS)[number]["value"];

export const PAGE_SIZES = [10, 20, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;

export type ExpenseQuery = {
  q: string;
  category: string;
  method: PaymentMethodValue | "";
  from: string;
  to: string;
  min: string;
  max: string;
  sort: ExpenseSort;
  page: number;
  size: number;
};

export const EMPTY_EXPENSE_QUERY: ExpenseQuery = {
  q: "",
  category: "",
  method: "",
  from: "",
  to: "",
  min: "",
  max: "",
  sort: "newest",
  page: 1,
  size: DEFAULT_PAGE_SIZE,
};

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: RawParams, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.trim() : "";
}

export function parseExpenseQuery(params: RawParams): ExpenseQuery {
  const q = read(params, "q").slice(0, 100);
  const category = /^[a-f0-9]{24}$/i.test(read(params, "category")) ? read(params, "category") : "";
  const methodRaw = read(params, "method");
  const method = PAYMENT_METHODS.some((m) => m.value === methodRaw) ? (methodRaw as PaymentMethodValue) : "";
  const from = parseDateOnly(read(params, "from")) ? read(params, "from") : "";
  const to = parseDateOnly(read(params, "to")) ? read(params, "to") : "";
  const min = parseAmountToMinor(read(params, "min")) !== null ? read(params, "min") : "";
  const max = parseAmountToMinor(read(params, "max")) !== null ? read(params, "max") : "";
  const sortRaw = read(params, "sort");
  const sort = EXPENSE_SORTS.some((s) => s.value === sortRaw) ? (sortRaw as ExpenseSort) : "newest";
  const pageNum = Number(read(params, "page"));
  const page = Number.isInteger(pageNum) && pageNum >= 1 && pageNum <= 100_000 ? pageNum : 1;
  const sizeNum = Number(read(params, "size"));
  const size = (PAGE_SIZES as readonly number[]).includes(sizeNum) ? sizeNum : DEFAULT_PAGE_SIZE;
  return { q, category, method, from, to, min, max, sort, page, size };
}

/** Build a query string with only the non-default values. */
export function serializeExpenseQuery(query: Partial<ExpenseQuery>): string {
  const params = new URLSearchParams();
  const full = { ...EMPTY_EXPENSE_QUERY, ...query };
  for (const key of ["q", "category", "method", "from", "to", "min", "max"] as const) {
    if (full[key]) params.set(key, full[key]);
  }
  if (full.sort !== "newest") params.set("sort", full.sort);
  if (full.size !== DEFAULT_PAGE_SIZE) params.set("size", String(full.size));
  if (full.page > 1) params.set("page", String(full.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** How many narrowing filters are applied (search and sort don't count). */
export function activeFilterCount(query: ExpenseQuery) {
  return [query.category, query.method, query.from, query.to, query.min, query.max].filter(Boolean).length;
}

export function hasAnyFilter(query: ExpenseQuery) {
  return Boolean(query.q) || activeFilterCount(query) > 0;
}
