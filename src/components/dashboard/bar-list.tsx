import { cn } from "@/lib/utils";

export type BarListItem = {
  key: string;
  label: string;
  value: number;
  valueLabel: string;
  /** Identity swatch shown beside the label (never used to colour the bar). */
  swatch?: string;
  hint?: string;
};

/**
 * Ranked horizontal bars for one series (magnitude by category, method, ...).
 * One hue for every bar; identity lives in the row label, not the colour.
 */
export function BarList({ items, total, label }: { items: BarListItem[]; total: number; label: string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul aria-label={label} className="flex flex-col gap-3.5">
      {items.map((item) => {
        const share = total > 0 ? Math.round((item.value / total) * 100) : 0;
        return (
          <li key={item.key} className="group">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="flex min-w-0 items-center gap-2 text-ink-2">
                {item.swatch && (
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: item.swatch }} />
                )}
                <span className="truncate font-medium">{item.label}</span>
                {item.hint && <span className="hidden shrink-0 text-faint sm:inline">{item.hint}</span>}
              </span>
              <span className="tabular shrink-0 font-semibold text-ink">
                {item.valueLabel}
                <span className="ml-2 w-9 font-normal text-muted">{share === 0 && item.value > 0 ? "<1" : share}%</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--color-chart-track)]" aria-hidden="true">
              <div
                className={cn("h-full rounded-r-[4px] bg-[var(--color-chart-series)] transition-[width] duration-500")}
                style={{ width: `${Math.max((item.value / max) * 100, item.value > 0 ? 2 : 0)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
