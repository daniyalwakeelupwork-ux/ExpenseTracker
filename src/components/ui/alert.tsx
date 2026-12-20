import type { ReactNode } from "react";
import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "info" | "success" | "warning" | "error";

const tones: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: { box: "border-info/15 bg-info-soft text-info", icon: <Info aria-hidden="true" /> },
  success: { box: "border-positive/15 bg-positive-soft text-positive", icon: <CircleCheck aria-hidden="true" /> },
  warning: { box: "border-warning/20 bg-warning-soft text-warning", icon: <TriangleExclamationPoint aria-hidden="true" /> },
  error: { box: "border-danger/15 bg-danger-soft text-danger", icon: <CircleExclamationPoint aria-hidden="true" /> },
};

/** Inline message for page- or form-level feedback. */
export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed", tones[tone].box, className)}
    >
      <span className="mt-px shrink-0 [&_svg]:size-4">{tones[tone].icon}</span>
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "text-ink-2")}>{children}</div>}
      </div>
    </div>
  );
}
