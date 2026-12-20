import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
};

/** Calm, explanatory placeholder for regions with no data yet. */
export function EmptyState({ icon, title, description, action, className, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-4 py-8" : "gap-3 px-6 py-12 sm:py-14",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "relative flex items-center justify-center rounded-2xl border border-line bg-paper text-pine-600",
          "before:absolute before:inset-1 before:rounded-[12px] before:border before:border-dashed before:border-line-strong/70",
          compact ? "size-11 [&_svg]:size-[18px]" : "size-14 [&_svg]:size-5",
        )}
      >
        {icon}
      </div>
      <div className="max-w-sm">
        <h3 className={cn("font-semibold text-ink", compact ? "text-sm" : "text-[15px]")}>{title}</h3>
        {description && <p className="mt-1 text-[13px] leading-relaxed text-muted">{description}</p>}
      </div>
      {action && <div className="mt-2 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
