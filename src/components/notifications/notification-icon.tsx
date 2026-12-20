import { CircleExclamationPoint, Flag, Info, TriangleExclamationPoint } from "lucide-react";
import { cn } from "@/lib/utils";

export type NotificationKind = "BUDGET_WARNING" | "BUDGET_EXCEEDED" | "MILESTONE" | "SYSTEM";

const typeStyle = {
  BUDGET_WARNING: { icon: TriangleExclamationPoint, className: "bg-warning-soft text-warning", label: "Budget warning" },
  BUDGET_EXCEEDED: { icon: CircleExclamationPoint, className: "bg-danger-soft text-danger", label: "Over budget" },
  MILESTONE: { icon: Flag, className: "bg-positive-soft text-positive", label: "Milestone" },
  SYSTEM: { icon: Info, className: "bg-info-soft text-info", label: "Notice" },
} as const;

export function notificationKindLabel(type: NotificationKind) {
  return typeStyle[type].label;
}

/** Type icon. The kind is also given as text for screen readers, never by colour alone. */
export function NotificationIcon({ type, size = "sm" }: { type: NotificationKind; size?: "sm" | "md" }) {
  const { icon: Icon, className, label } = typeStyle[type];
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        size === "md" ? "size-9" : "mt-0.5 size-7",
        className,
      )}
    >
      <Icon className={size === "md" ? "size-4" : "size-3.5"} aria-hidden="true" />
      <span className="sr-only">{label}:</span>
    </span>
  );
}
