import type { ReactNode } from "react";

/**
 * Empty chart canvas: faint gridlines and a message, with no plotted values.
 * Real charts replace this once data exists (Phase 3).
 */
export function ChartFrame({ title, description }: { title: string; description: string }) {
  return (
    <div className="relative mx-5 mb-5 overflow-hidden rounded-xl border border-dashed border-line-strong/70 bg-paper/50 h-[180px] sm:mx-6 sm:h-[240px]">
      <div aria-hidden="true" className="absolute inset-x-5 inset-y-6 flex flex-col justify-between">
        {Array.from({ length: 5 }).map((_, i) => (
          <span key={i} className="h-px w-full bg-line/80" />
        ))}
      </div>
      <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="rounded-full bg-surface px-3 py-1 text-[13px] font-medium text-ink-2 shadow-[var(--shadow-card)] ring-1 ring-line">
          {title}
        </p>
        <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

export function ChartLegendNote({ children }: { children: ReactNode }) {
  return <p className="px-5 pb-5 text-xs text-faint sm:px-6">{children}</p>;
}
