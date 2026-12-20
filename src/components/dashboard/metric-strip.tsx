import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Metric = {
  label: string;
  /** Formatted value. `null` renders an explicit "no data" state. */
  value: string | null;
  caption: ReactNode;
  icon: ReactNode;
  /** Optional extra visual under the value (e.g. a meter). */
  extra?: ReactNode;
};

/** One panel of summary figures separated by hairline rules. */
export function MetricStrip({ metrics, className, label = "Summary" }: { metrics: Metric[]; className?: string; label?: string }) {
  return (
    <section
      aria-label={label}
      className={cn(
        "grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)] xl:grid-cols-4",
        className,
      )}
    >
      {metrics.map((m, i) => (
        <div
          key={m.label}
          className={cn(
            "flex min-w-0 flex-col gap-3 border-line px-4 py-4 sm:px-6 sm:py-5",
            i % 2 === 1 && "border-l",
            i >= 2 && "border-t xl:border-t-0",
            i > 0 && "xl:border-l",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="truncate text-[13px] font-medium text-muted">{m.label}</p>
            <span aria-hidden="true" className="text-faint [&_svg]:size-4">
              {m.icon}
            </span>
          </div>
          {m.value === null ? (
            <p className="font-display text-[26px] font-normal leading-none tracking-[-0.02em] text-line-strong sm:text-[30px]">
              <span aria-hidden="true">—</span>
              <span className="sr-only">No data</span>
            </p>
          ) : (
            <p className="tabular truncate font-display text-[22px] font-normal leading-none tracking-[-0.02em] text-ink sm:text-[30px]">
              {m.value}
            </p>
          )}
          {m.extra}
          <div className="text-xs leading-relaxed text-muted sm:text-[13px]">{m.caption}</div>
        </div>
      ))}
    </section>
  );
}

/** Signed change versus a comparison period. More spending is shown as the cautionary direction. */
export function SpendingDelta({ pct, comparison }: { pct: number | null; comparison: string }) {
  if (pct === null) return <span>Nothing spent {comparison}</span>;
  const rounded = Math.round(Math.abs(pct));
  if (rounded === 0) return <span>About the same as {comparison}</span>;
  const up = pct > 0;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={cn("inline-flex items-center gap-0.5 font-semibold", up ? "text-danger" : "text-positive")}>
        <span aria-hidden="true">{up ? "↑" : "↓"}</span>
        {rounded}%
      </span>
      <span>
        {up ? "more" : "less"} than {comparison}
      </span>
    </span>
  );
}
