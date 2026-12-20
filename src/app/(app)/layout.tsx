import { QuickAddProvider } from "@/components/expenses/quick-add";
import { MemberHeader } from "@/components/site/member-header";
import { SiteFooter } from "@/components/site/site-footer";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone, toISODate } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { listCategoriesForUser } from "@/server/categories";
import { db } from "@/server/db";
import { syncNotificationsIfStale, unreadCount } from "@/server/notifications";

/** Signed-in pages use the same website frame as the public pages: header, centred content, footer. */
export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const today = todayInTimeZone(appTimeZone());
  await syncNotificationsIfStale(db, user.id, today);
  const [categories, unread] = await Promise.all([listCategoriesForUser(db, user.id), unreadCount(db, user.id)]);

  return (
    <QuickAddProvider
      categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      currency={user.currency}
      today={toISODate(today)}
    >
      <div className="flex min-h-dvh flex-col">
        <MemberHeader user={{ name: user.name, email: user.email, role: user.role }} unreadCount={unread} />
        <main id="main" className="flex-1">
          <div className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-8 sm:px-8 lg:pt-12">{children}</div>
        </main>
        <SiteFooter signedIn />
      </div>
    </QuickAddProvider>
  );
}
