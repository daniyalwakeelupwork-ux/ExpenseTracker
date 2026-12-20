import { cn } from "@/lib/utils";
import { siteConfig } from "@/lib/site";

/** EXPENSE TRACKER mark: three ledger rules, the last one settled in the accent colour. */
export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="9" fill={inverted ? "#f6f4ee" : "#133729"} />
      <rect x="8" y="9" width="11" height="2.4" rx="1.2" fill="#80aa93" />
      <rect x="8" y="14.8" width="16" height="2.4" rx="1.2" fill={inverted ? "#306b51" : "#d7e6dd"} />
      <rect x="8" y="20.6" width="8" height="2.4" rx="1.2" fill="#23876a" />
      <circle cx="21.4" cy="21.8" r="2.3" fill="#23876a" />
    </svg>
  );
}

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark inverted={inverted} />
      <span
        className={cn(
          "font-display text-[19px] font-medium tracking-[-0.02em]",
          inverted ? "text-paper" : "text-ink",
        )}
      >
        {siteConfig.name}
      </span>
    </span>
  );
}
