import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, History } from "lucide-react";
import { RoleBadge, StatusBadge } from "@/components/admin/admin-bits";
import { UserActions } from "@/components/admin/user-actions";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AUDIT_LABELS, describeAuditMetadata } from "@/lib/admin";
import { appTimeZone } from "@/lib/config";
import { formatDateIn, formatDateTime } from "@/lib/format";
import { getUserDetail } from "@/server/admin/users";
import { requireAdmin } from "@/server/auth/session";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "User details" };

export default async function AdminUserPage({ params }: PageProps<"/admin/users/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const detail = await getUserDetail(db, id);
  if (!detail) notFound();
  const { user, counts, history, activeAdmins } = detail;
  const tz = appTimeZone();
  const isSelf = admin.id === user.id;
  const isLastAdmin = user.role === "ADMIN" && user.status === "ACTIVE" && activeAdmins <= 1;

  const facts: [string, React.ReactNode][] = [
    ["Email", user.email],
    ["Joined", formatDateIn(user.createdAt, tz)],
    ["Last sign-in", user.lastLoginAt ? formatDateTime(user.lastLoginAt, tz) : "Never"],
    ["Currency", user.currency],
  ];
  if (user.status === "BANNED") {
    facts.push(["Banned", user.bannedAt ? formatDateTime(user.bannedAt, tz) : "Yes"]);
    facts.push(["Ban reason", user.bannedReason ?? "None given"]);
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div>
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All users
        </Link>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate font-display text-[28px] font-medium leading-[1.1] tracking-[-0.02em] text-ink sm:text-[32px]">
              {user.name}
              {isSelf && <span className="ml-2 align-middle text-sm font-normal text-muted">(you)</span>}
            </h1>
            <p className="mt-2 truncate text-[15px] text-muted">{user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <RoleBadge role={user.role} />
            <StatusBadge status={user.status} />
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Details" />
            <dl className="mt-4 divide-y divide-line/80 border-t border-line">
              {facts.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 px-5 py-3 text-sm sm:px-6">
                  <dt className="text-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Usage" description="Counts only. The records themselves stay private to this person." />
            <dl className="mt-4 grid grid-cols-3 divide-x divide-line border-t border-line">
              {(
                [
                  ["Expenses", counts.expenses],
                  ["Budgets", counts.budgets],
                  ["Own categories", counts.categories],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex flex-col gap-1 px-4 py-4 sm:px-6">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="tabular font-display text-2xl text-ink">{value.toLocaleString("en-US")}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Access" description="Changes take effect immediately and are recorded in the audit log." />
            <UserActions
              user={{ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status }}
              isSelf={isSelf}
              isLastAdmin={isLastAdmin}
            />
          </Card>
          <Card>
            <CardHeader title="History" description="Administrator actions on this account, newest first" />
            {history.length === 0 ? (
              <EmptyState compact icon={<History />} title="No administrator actions yet" className="pb-10" />
            ) : (
              <ol aria-label="Account history" className="mt-4 divide-y divide-line/80 border-t border-line">
                {history.map((h) => {
                  const lines = describeAuditMetadata(h.action, h.metadata);
                  return (
                    <li key={h.id} className="px-5 py-3 sm:px-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm font-medium text-ink">{AUDIT_LABELS[h.action]}</p>
                        <time dateTime={h.createdAt.toISOString()} className="text-xs text-muted">
                          {formatDateTime(h.createdAt, tz)}
                        </time>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">by {h.actorEmail}</p>
                      {lines.length > 0 && <p className="mt-1 text-[13px] text-ink-2">{lines.join(" · ")}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
