import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Table primitives. The wrapper scrolls horizontally inside its own box so
 * a wide table never pushes the page wider than the viewport.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="w-full overflow-x-auto overscroll-x-contain">
      <table className={cn("w-full border-collapse text-left text-sm", className)} {...props} />
    </div>
  );
}

export function TableHead({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("border-b border-line bg-paper/70", className)} {...props} />;
}

export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("divide-y divide-line/80", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("transition-colors hover:bg-paper/60", className)} {...props} />;
}

type CellAlign = { align?: "left" | "right" | "center"; numeric?: boolean };

const alignClass = { left: "text-left", right: "text-right", center: "text-center" };

export function TableHeaderCell({ className, align = "left", numeric, ...props }: ComponentProps<"th"> & CellAlign) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6",
        alignClass[numeric ? "right" : align],
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, align = "left", numeric, ...props }: ComponentProps<"td"> & CellAlign) {
  return (
    <td
      className={cn(
        "px-4 py-3 text-ink-2 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6",
        alignClass[numeric ? "right" : align],
        numeric && "tabular whitespace-nowrap font-medium text-ink",
        className,
      )}
      {...props}
    />
  );
}

/** Full-width row used for empty and loading table states. */
export function TableMessageRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="p-0">
        {children}
      </td>
    </tr>
  );
}
