import { CircleCheck, CircleExclamationPoint, TriangleExclamationPoint } from "lucide-react";
import type { BudgetState } from "@/lib/budget";
import { WARNING_THRESHOLD } from "@/lib/budget";
import { cn } from "@/lib/utils";

const stateStyle: Record<BudgetState, { bar: string; text: string; label: string; icon: React.ReactNode }> = {
  on_track: {
    bar: "bg-[var(--color-chart-series)]",
    text: "text-positive",
    label: "On track",
    icon: <CircleCheck aria-hidden="true" className="size-3.5" />,
  },
  warning: {
    bar: "bg-[var(--color-chart-warning)]",
    text: "text-warning",
    label: "Nearly used",
    icon: <TriangleExclamationPoint aria-hidden="true" className="size-3.5" />,
  },
  exceeded: {
    bar: "bg-[var(--color-chart-danger)]",
    text: "text-danger",
    label: "Exceeded",
    icon: <CircleExclamationPoint aria-hidden="true" className="size-3.5" />,
  },
};

export function budgetStateLabel(state: BudgetState) {
  return stateStyle[state].label;
}

/** Status label with icon: colour never carries the state alone. */
export function BudgetStateTag({ state }: { state: BudgetState }) {
  const s = stateStyle[state];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", s.text)}>
      {s.icon}
      {s.label}
    </span>
  );
}

/**
 * Consumption bar on a 0-120% scale with reference marks at 80% (warning)
 * and 100% (limit), so overspending stays visible instead of being clipped.
 */
export function BudgetMeter({ percent, state, size = "md" }: { percent: number; state: BudgetState; size?: "sm" | "md" }) {
  const SCALE = 120;
  const width = Math.min(percent, SCALE) / SCALE * 100;
  return (
    <div className={cn("relative", size === "md" ? "h-2.5" : "h-1.5")} aria-hidden="true">
      <div className="absolute inset-0 overflow-hidden rounded-full bg-[var(--color-chart-track)]">
        <div className={cn("h-full rounded-r-[4px]", stateStyle[state].bar)} style={{ width: `${width}%` }} />
      </div>
      {[WARNING_THRESHOLD, 100].map((mark) => (
        <span
          key={mark}
          className="absolute -inset-y-1 w-0 border-l-[1.5px] border-dashed border-muted/70"
          style={{ left: `${(mark / SCALE) * 100}%` }}
        />
      ))}
    </div>
  );
}
