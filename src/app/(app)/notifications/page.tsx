import type { Metadata } from "next";
import { MarkAllReadButton, NotificationCentre } from "@/components/notifications/notification-centre";
import { PageHeader } from "@/components/ui/page-header";
import { appTimeZone } from "@/lib/config";
import { addDays, todayInTimeZone, toISODate } from "@/lib/dates";
import { formatLongDate } from "@/lib/format";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { listNotifications, syncNotificationsIfStale } from "@/server/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const user = await requireUser();
  const params = await searchParams;
  const unreadOnly = params.show === "unread";
  const pageNum = Number(Array.isArray(params.page) ? params.page[0] : params.page);
  const tz = appTimeZone();
  const today = todayInTimeZone(tz);

  // Catch anything that became due since the last change, such as a budget period that just finished.
  // Shared with the layout and limited to once a minute, so browsing stays fast.
  await syncNotificationsIfStale(db, user.id, today);
  const list = await listNotifications(db, user.id, {
    unreadOnly,
    page: Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1,
  });

  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const todayKey = toISODate(today);
  const yesterdayKey = toISODate(addDays(today, -1));
  const items = list.items.map((n) => {
    const key = dayKey.format(new Date(n.createdAt));
    const dayLabel = key === todayKey ? "Today" : key === yesterdayKey ? "Yesterday" : formatLongDate(key);
    return { ...n, dayLabel };
  });

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Budget alerts, milestones and notices. They appear here and on your dashboard; email and push notifications aren’t set up."
        actions={<MarkAllReadButton unread={list.unread} />}
      />
      <NotificationCentre
        items={items}
        unreadOnly={unreadOnly}
        total={list.total}
        unread={list.unread}
        page={list.page}
        pageCount={list.pageCount}
      />
    </>
  );
}
