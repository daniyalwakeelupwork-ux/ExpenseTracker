/** Largest single amount (in minor units) accepted for an expense or budget: 10,000,000.00. */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, compact: boolean) {
  const key = `${currency}:${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      ...(compact
        ? { notation: "compact", maximumFractionDigits: 1 }
        : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
    formatters.set(key, f);
  }
  return f;
}

/** Format integer minor units (e.g. paisa) as currency: 125050 → "Rs 1,250.50". */
export function formatMoney(minor: number, currency = "PKR", options: { compact?: boolean } = {}) {
  return formatter(currency, Boolean(options.compact)).format(minor / 100);
}

/**
 * Parse a user-typed amount ("1,250.5", "  300 ") into integer minor units.
 * Uses string arithmetic so 0.1 + 0.2 style float errors can't occur.
 */
export function parseAmountToMinor(input: string): number | null {
  const cleaned = input.replace(/[,\s]/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!m) return null;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Signed percentage change from `previous` to `current`; null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}
