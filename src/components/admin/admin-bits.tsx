import Link from "next/link";
import type { Role, UserStatus } from "@prisma/client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, STATUS_LABELS } from "@/lib/admin";
import { cn } from "@/lib/utils";

export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={role === "ADMIN" ? "accent" : "neutral"}>{ROLE_LABELS[role]}</Badge>;
}

export function StatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge tone={status === "BANNED" ? "danger" : "positive"} dot>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** Previous / next pagination with the current position, as plain links (works without JavaScript). */
export function Pager({
  page,
  pageCount,
  total,
  noun,
  href,
}: {
  page: number;
  pageCount: number;
  total: number;
  noun: [string, string];
  href: (page: number) => string;
}) {
  if (total === 0) return null;
  const link = "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[13px] font-medium ring-1 ring-inset ring-line transition-colors";
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 sm:px-6">
      <p className="text-[13px] text-muted">
        {total.toLocaleString("en-US")} {total === 1 ? noun[0] : noun[1]}
        {pageCount > 1 && ` · page ${page} of ${pageCount}`}
      </p>
      {pageCount > 1 && (
        <div className="flex items-center gap-2">
          {page > 1 ? (
            <Link href={href(page - 1)} className={cn(link, "text-ink-2 hover:bg-paper-2")}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              Previous
            </Link>
          ) : (
            <span aria-disabled="true" className={cn(link, "text-faint")}>
              <ChevronLeft className="size-4" aria-hidden="true" />
              Previous
            </span>
          )}
          {page < pageCount ? (
            <Link href={href(page + 1)} className={cn(link, "text-ink-2 hover:bg-paper-2")}>
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <span aria-disabled="true" className={cn(link, "text-faint")}>
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
          )}
        </div>
      )}
    </nav>
  );
}
