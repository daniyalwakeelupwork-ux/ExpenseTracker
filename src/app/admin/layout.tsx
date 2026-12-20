import type { Metadata } from "next";
import { AdminHeader } from "@/components/admin/admin-header";
import { requireAdmin } from "@/server/auth/session";

export const metadata: Metadata = {
  title: { template: "%s · Admin · EXPENSE TRACKER", default: "Admin · EXPENSE TRACKER" },
  robots: { index: false, follow: false },
};

/**
 * The admin area. Only active administrators get past requireAdmin (checked
 * against the database on every request); everyone else is sent to their
 * own dashboard. Every admin action checks again on the server.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <AdminHeader user={{ name: user.name, email: user.email }} />
      <main id="main" className="flex-1">
        <div className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-8 sm:px-8 lg:pt-12">{children}</div>
      </main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-[1180px] px-5 py-5 text-xs text-faint sm:px-8">
          Administration. Every change made here is recorded in the audit log with your name and the time.
        </p>
      </footer>
    </div>
  );
}
