import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { Pager, RoleBadge, StatusBadge } from "@/components/admin/admin-bits";
import { UserFilters } from "@/components/admin/user-filters";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableMessageRow, TableRow } from "@/components/ui/table";
import { parseUserQuery, serializeUserQuery } from "@/lib/admin";
import { appTimeZone } from "@/lib/config";
import { formatDateIn, formatDateTime } from "@/lib/format";
import { listUsers } from "@/server/admin/users";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const query = parseUserQuery(await searchParams);
  const { rows, total, page, pageCount } = await listUsers(db, query);
  const tz = appTimeZone();
  const filtered = Boolean(query.q || query.role || query.status);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow="Administration"
        title="Users"
        description="Find an account to see its details, ban or unban it, or change its role."
      />
      <Card>
        <UserFilters query={query} />
        <div className="border-t border-line">
          <Table>
            <caption className="sr-only">Accounts</caption>
            <TableHead>
              <tr>
                <TableHeaderCell>Account</TableHeaderCell>
                <TableHeaderCell className="hidden sm:table-cell">Role</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell numeric className="hidden md:table-cell">
                  Expenses
                </TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">Joined</TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">Last sign-in</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableMessageRow colSpan={6}>
                  <EmptyState
                    compact
                    icon={<Users />}
                    title={filtered ? "No accounts match" : "No accounts yet"}
                    description={filtered ? "Try a different search, or clear the role and status filters." : undefined}
                  />
                </TableMessageRow>
              ) : (
                rows.map((u) => (
                  <TableRow key={u.id} className="relative">
                    <TableCell>
                      <Link href={`/admin/users/${u.id}`} className="block max-w-[18rem] after:absolute after:inset-0 focus-visible:outline-none">
                        <span className="block truncate font-medium text-ink">{u.name}</span>
                        <span className="block truncate text-xs text-muted">{u.email}</span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <RoleBadge role={u.role} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={u.status} />
                    </TableCell>
                    <TableCell numeric className="hidden md:table-cell">
                      {u.expenseCount.toLocaleString("en-US")}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted lg:table-cell">{formatDateIn(u.createdAt, tz)}</TableCell>
                    <TableCell className="hidden whitespace-nowrap text-muted lg:table-cell">
                      {u.lastLoginAt ? formatDateTime(u.lastLoginAt, tz) : "Never"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} pageCount={pageCount} total={total} noun={["account", "accounts"]} href={(p) => `/admin/users${serializeUserQuery({ ...query, page: p })}`} />
      </Card>
    </div>
  );
}
