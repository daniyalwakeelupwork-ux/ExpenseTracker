import type { Metadata } from "next";
import Link from "next/link";
import { Ban, History, ReceiptText, ShieldCheck, Tags, UserPlus, Users, UserCheck } from "lucide-react";
import { RoleBadge, StatusBadge } from "@/components/admin/admin-bits";
import { MetricStrip, type Metric } from "@/components/dashboard/metric-strip";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AUDIT_LABELS } from "@/lib/admin";
import { formatRelativeTime } from "@/lib/format";
import { getAdminOverview } from "@/server/admin/overview";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Overview" };

const n = (v: number) => v.toLocaleString("en-US");

export default async function AdminOverviewPage() {
  const o = await getAdminOverview(db);
  const now = new Date();

  const people: Metric[] = [
    { label: "Total users", value: n(o.users.total), icon: <Users />, caption: `${n(o.users.new30)} joined in the last 30 days` },
    { label: "Active users", value: n(o.users.active), icon: <UserCheck />, caption: "Can sign in" },
    { label: "Banned users", value: n(o.users.banned), icon: <Ban />, caption: o.users.banned === 0 ? "Nobody is banned" : "Can’t sign in" },
    { label: "Administrators", value: n(o.users.admins), icon: <ShieldCheck />, caption: "Active accounts with admin access" },
  ];
  const data: Metric[] = [
    { label: "Transactions", value: n(o.expenses.total), icon: <ReceiptText />, caption: `${n(o.expenses.last30)} recorded in the last 30 days` },
    {
      label: "Categories",
      value: n(o.categories.shared + o.categories.personal),
      icon: <Tags />,
      caption: `${n(o.categories.shared)} shared, ${n(o.categories.personal)} personal`,
    },
  ];

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow="Administration"
        title="Overview"
        description="Accounts, activity and shared settings across EXPENSE TRACKER. Figures are counts only; nobody’s spending is shown here."
        actions={
          <>
            <ButtonLink href="/admin/categories" variant="secondary">
              Shared categories
            </ButtonLink>
            <ButtonLink href="/admin/users">Manage users</ButtonLink>
          </>
        }
      />

      <MetricStrip label="Accounts" metrics={people} />
      <MetricStrip label="Data" metrics={data} className="xl:grid-cols-2" />

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent registrations"
            description="The newest accounts"
            action={
              <ButtonLink href="/admin/users" variant="ghost" size="sm">
                All users
              </ButtonLink>
            }
          />
          {o.recentUsers.length === 0 ? (
            <EmptyState compact icon={<UserPlus />} title="No accounts yet" className="pb-10" />
          ) : (
            <ul aria-label="Recent registrations" className="mt-4 divide-y divide-line/80 border-t border-line">
              {o.recentUsers.map((u) => (
                <li key={u.id}>
                  <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-paper/60 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{u.name}</p>
                      <p className="truncate text-xs text-muted">{u.email}</p>
                    </div>
                    <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                      {u.role === "ADMIN" && <RoleBadge role={u.role} />}
                      {u.status === "BANNED" && <StatusBadge status={u.status} />}
                    </div>
                    <span className="shrink-0 text-xs text-muted">{formatRelativeTime(u.createdAt, now)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent activity"
            description="The latest administrator actions"
            action={
              <ButtonLink href="/admin/audit" variant="ghost" size="sm">
                Audit log
              </ButtonLink>
            }
          />
          {o.recentActivity.length === 0 ? (
            <EmptyState
              compact
              icon={<History />}
              title="No administrator actions yet"
              description="Bans, role changes and category changes will be listed here."
              className="pb-10"
            />
          ) : (
            <ul aria-label="Recent activity" className="mt-4 divide-y divide-line/80 border-t border-line">
              {o.recentActivity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink">
                      <span className="font-medium">{AUDIT_LABELS[a.action]}</span>
                      {a.targetLabel && (
                        <>
                          {": "}
                          {a.targetType === "User" && a.targetId ? (
                            <Link href={`/admin/users/${a.targetId}`} className="text-pine-700 underline-offset-2 hover:underline">
                              {a.targetLabel}
                            </Link>
                          ) : (
                            a.targetLabel
                          )}
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">by {a.actorEmail}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted">{formatRelativeTime(a.createdAt, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
