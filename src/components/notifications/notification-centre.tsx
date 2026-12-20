"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, CheckCheck, ChevronLeft, ChevronRight, MailCheck } from "lucide-react";
import { markAllReadAction, setNotificationReadAction } from "@/actions/notifications";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/server/notifications";
import { NotificationIcon } from "./notification-icon";

export type CentreItem = NotificationItem & { dayLabel: string };

type Props = {
  items: CentreItem[];
  unreadOnly: boolean;
  total: number;
  unread: number;
  page: number;
  pageCount: number;
};

const hrefFor = (unreadOnly: boolean, page = 1) => {
  const params = new URLSearchParams();
  if (unreadOnly) params.set("show", "unread");
  if (page > 1) params.set("page", String(page));
  const s = params.toString();
  return `/notifications${s ? `?${s}` : ""}`;
};

export function MarkAllReadButton({ unread }: { unread: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={unread === 0}
      loading={pending}
      leadingIcon={<CheckCheck className="size-4" aria-hidden="true" />}
      onClick={async () => {
        setPending(true);
        try {
          const result = await markAllReadAction();
          if (result.ok) {
            toast({ tone: "success", title: "All caught up", description: `${result.count ?? 0} marked as read.` });
            router.refresh();
          } else toast({ tone: "error", title: "Couldn’t mark as read", description: result.error });
        } catch {
          toast({ tone: "error", title: "Couldn’t mark as read", description: "Check your connection and try again." });
        }
        setPending(false);
      }}
    >
      Mark all as read
    </Button>
  );
}

export function NotificationCentre({ items, unreadOnly, total, unread, page, pageCount }: Props) {
  const groups: { label: string; items: CentreItem[] }[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.label === item.dayLabel) last.items.push(item);
    else groups.push({ label: item.dayLabel, items: [item] });
  }

  return (
    <div className="mt-8">
      <nav aria-label="Filter notifications" className="mb-4 flex gap-1 rounded-[10px] border border-line bg-paper p-1 sm:inline-flex">
        <FilterTab href={hrefFor(false)} current={!unreadOnly} label="All" />
        <FilterTab href={hrefFor(true)} current={unreadOnly} label="Unread" count={unread} />
      </nav>

      <Card>
        {items.length === 0 ? (
          unreadOnly ? (
            <EmptyState
              icon={<MailCheck />}
              title="You’re all caught up"
              description="There are no unread notifications."
              action={
                total === 0 && unread === 0 ? undefined : (
                  <ButtonLink href={hrefFor(false)} variant="secondary" size="sm">
                    Show all notifications
                  </ButtonLink>
                )
              }
            />
          ) : (
            <EmptyState
              icon={<Bell />}
              title="No notifications yet"
              description="Budget warnings, over-budget alerts and milestones will appear here as you record expenses."
            />
          )
        ) : (
          groups.map((group, gi) => (
            <section key={group.label} aria-label={group.label} className={cn(gi > 0 && "border-t border-line")}>
              <h2 className="bg-paper/60 px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted sm:px-6">
                {group.label}
              </h2>
              <ul className="divide-y divide-line/80 border-t border-line/80">
                {group.items.map((item) => (
                  <NotificationRow key={item.id} item={item} />
                ))}
              </ul>
            </section>
          ))
        )}

        {pageCount > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line bg-paper/50 px-5 py-3 text-[13px] text-muted sm:px-6">
            <span className="tabular">
              Page {page} of {pageCount}
            </span>
            <div className="flex gap-1">
              <ButtonLink
                href={hrefFor(unreadOnly, page - 1)}
                variant="ghost"
                size="sm"
                aria-disabled={page <= 1}
                tabIndex={page <= 1 ? -1 : undefined}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Newer
              </ButtonLink>
              <ButtonLink
                href={hrefFor(unreadOnly, page + 1)}
                variant="ghost"
                size="sm"
                aria-disabled={page >= pageCount}
                tabIndex={page >= pageCount ? -1 : undefined}
              >
                Older
                <ChevronRight className="size-4" aria-hidden="true" />
              </ButtonLink>
            </div>
          </nav>
        )}
      </Card>
    </div>
  );
}

function FilterTab({ href, current, label, count }: { href: string; current: boolean; label: string; count?: number }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-8 flex-1 items-center justify-center gap-2 rounded-[7px] px-4 text-[13px] font-medium transition-colors sm:flex-none",
        "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
        current ? "bg-surface text-ink shadow-[var(--shadow-card)] ring-1 ring-line" : "text-muted hover:text-ink",
      )}
    >
      {label}
      {count !== undefined && count > 0 && (
        <span className="tabular rounded-full bg-pine-800 px-1.5 text-[11px] font-semibold leading-[18px] text-white">{count}</span>
      )}
    </Link>
  );
}

function NotificationRow({ item }: { item: CentreItem }) {
  const router = useRouter();
  const { toast } = useToast();
  const [read, setRead] = useState(item.read);
  const [, startTransition] = useTransition();

  // Follow the server when it refreshes (e.g. after "Mark all as read").
  const [synced, setSynced] = useState(item.read);
  if (item.read !== synced) {
    setSynced(item.read);
    setRead(item.read);
  }

  const update = async (next: boolean) => {
    setRead(next);
    try {
      const result = await setNotificationReadAction(item.id, next);
      if (!result.ok) throw new Error(result.error);
      startTransition(() => router.refresh());
    } catch {
      setRead(!next);
      toast({ tone: "error", title: "Couldn’t update the notification", description: "Check your connection and try again." });
    }
  };

  const open = async () => {
    if (!item.href) return;
    if (!read) await update(true);
    router.push(item.href);
  };

  return (
    <li className={cn("flex gap-3 px-5 py-4 sm:px-6", !read && "bg-accent-soft/35")}>
      <NotificationIcon type={item.type} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className={cn("text-sm", read ? "font-medium text-ink-2" : "font-semibold text-ink")}>{item.title}</h3>
          {!read && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-pine-700">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              Unread
            </span>
          )}
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{item.message}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()} className="text-xs text-faint">
            {formatRelativeTime(item.createdAt)}
          </time>
          {item.href && (
            <button
              type="button"
              onClick={open}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-pine-700 hover:underline focus-visible:outline-none focus-visible:underline"
            >
              View budget
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => update(!read)}
            className="text-[13px] font-medium text-muted hover:text-ink hover:underline focus-visible:outline-none focus-visible:underline"
          >
            {read ? "Mark as unread" : "Mark as read"}
            <span className="sr-only">: {item.title}</span>
          </button>
        </div>
      </div>
    </li>
  );
}
