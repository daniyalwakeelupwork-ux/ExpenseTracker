import { cn } from "@/lib/utils";

type SpinnerProps = {
  className?: string;
  size?: "sm" | "md" | "lg";
  label?: string;
};

const sizes = { sm: "size-3.5 border-[1.5px]", md: "size-5 border-2", lg: "size-8 border-[2.5px]" };

/** Accessible loading indicator. Inherits colour from `currentColor`. */
export function Spinner({ className, size = "md", label = "Loading" }: SpinnerProps) {
  return (
    <span role="status" aria-live="polite" className={cn("inline-flex items-center", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "inline-block animate-spin rounded-full border-current border-r-transparent opacity-80",
          sizes[size],
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Shimmer-free placeholder block used while content loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-paper-3/70", className)} />;
}

/** Centred loading state for a whole region or page. */
export function LoadingState({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex min-h-48 flex-col items-center justify-center gap-3 text-pine-600", className)}>
      <Spinner size="lg" label={label} />
      <p className="text-sm text-muted">{label}…</p>
    </div>
  );
}
