import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "positive" | "warning" | "danger" | "info" | "accent";

const tones: Record<BadgeTone, { chip: string; dot: string }> = {
  neutral: { chip: "bg-paper-2 text-ink-2 ring-line", dot: "bg-faint" },
  positive: { chip: "bg-positive-soft text-positive ring-positive/15", dot: "bg-positive" },
  warning: { chip: "bg-warning-soft text-warning ring-warning/20", dot: "bg-warning" },
  danger: { chip: "bg-danger-soft text-danger ring-danger/15", dot: "bg-danger" },
  info: { chip: "bg-info-soft text-info ring-info/15", dot: "bg-info" },
  accent: { chip: "bg-accent-soft text-pine-700 ring-accent/20", dot: "bg-accent" },
};

type BadgeProps = {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
};

export function Badge({ children, tone = "neutral", dot = false, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        tones[tone].chip,
        className,
      )}
    >
      {dot && <span aria-hidden="true" className={cn("size-1.5 rounded-full", tones[tone].dot)} />}
      {children}
    </span>
  );
}
