import Link from "next/link";
import { Bell } from "lucide-react";
import { NotificationIcon } from "@/components/notifications/notification-icon";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  type: "BUDGET_WARNING" | "BUDGET_EXCEEDED" | "MILESTONE" | "SYSTEM";
  title: string;
  message: string;
  createdAt: Date;
  readAt: Date | null;
  budgetId: string | null;
};

export function RecentNotifications({ items, unreadCount }: { items: Item[]; unreadCount: number }) {
  return (
    <Card>
      <CardHeader
        title="Notifications"
        description={unreadCount > 0 ? `${unreadCount} unread` : undefined}
        action={
          items.length > 0 ? (
            <ButtonLink href="/notifications" variant="ghost" size="sm">
              View all
            </ButtonLink>
          ) : undefined
        }
      />
      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<Bell />}
          title="You’re all caught up"
          description="Budget warnings and other notices will show up here."
        />
      ) : (
        <ul className="mt-3 divide-y divide-line/80 border-t border-line">
          {items.map((n) => {
            const body = (
              <>
                <NotificationIcon type={n.type} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate text-sm", n.readAt ? "text-ink-2" : "font-semibold text-ink")}>{n.title}</span>
                    {!n.readAt && (
                      <span className="size-1.5 shrink-0 rounded-full bg-accent">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">{n.message}</span>
                  <span className="mt-1 block text-[11px] text-faint">{formatRelativeTime(n.createdAt)}</span>
                </span>
              </>
            );
            return (
              <li key={n.id}>
                {n.budgetId ? (
                  <Link href={`/budgets/${n.budgetId}`} className="flex gap-3 px-5 py-3 transition-colors hover:bg-paper/70 sm:px-6">
                    {body}
                  </Link>
                ) : (
                  <div className="flex gap-3 px-5 py-3 sm:px-6">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
