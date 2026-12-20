import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { Pager } from "@/components/admin/admin-bits";
import { AuditFilter } from "@/components/admin/audit-filter";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableMessageRow, TableRow } from "@/components/ui/table";
import { AUDIT_LABELS, describeAuditMetadata, parseAuditQuery, serializeAuditQuery } from "@/lib/admin";
import { appTimeZone } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import { listAuditLogs } from "@/server/admin/overview";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Audit log" };

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const query = parseAuditQuery(await searchParams);
  const { rows, total, page, pageCount } = await listAuditLogs(db, query);
  const tz = appTimeZone();

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow="Administration"
        title="Audit log"
        description="Every ban, unban, role change and shared-category change: who did it, to what, and when. Entries can’t be edited or deleted from EXPENSE TRACKER."
      />
      <Card>
        <AuditFilter query={query} />
        <div className="border-t border-line">
          <Table>
            <caption className="sr-only">Audit log entries, newest first</caption>
            <TableHead>
              <tr>
                <TableHeaderCell>When</TableHeaderCell>
                <TableHeaderCell>Action</TableHeaderCell>
                <TableHeaderCell>Target</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">Administrator</TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">Details</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableMessageRow colSpan={5}>
                  <EmptyState
                    compact
                    icon={<History />}
                    title={query.action ? "No entries for this action" : "No entries yet"}
                    description="Administrator actions are recorded here as they happen."
                  />
                </TableMessageRow>
              ) : (
                rows.map((r) => {
                  const lines = describeAuditMetadata(r.action, r.metadata);
                  return (
                    <TableRow key={r.id} className="align-top">
                      <TableCell className="whitespace-nowrap text-muted">
                        <time dateTime={r.createdAt.toISOString()}>{formatDateTime(r.createdAt, tz)}</time>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-medium text-ink">{AUDIT_LABELS[r.action]}</TableCell>
                      <TableCell>
                        <span className="block text-[11px] uppercase tracking-[0.08em] text-faint">{r.targetType === "User" ? "Account" : "Category"}</span>
                        {r.targetType === "User" && r.targetId ? (
                          <Link href={`/admin/users/${r.targetId}`} className="break-all text-pine-700 underline-offset-2 hover:underline">
                            {r.targetLabel ?? r.targetId}
                          </Link>
                        ) : (
                          <span className="break-words">{r.targetLabel ?? "—"}</span>
                        )}
                        <span className="mt-1 block text-xs text-muted md:hidden">by {r.actorEmail}</span>
                        {lines.length > 0 && <span className="mt-1 block text-xs text-ink-2 lg:hidden">{lines.join(" · ")}</span>}
                      </TableCell>
                      <TableCell className="hidden break-all md:table-cell">{r.actorEmail}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {lines.length === 0 ? (
                          <span className="text-faint">—</span>
                        ) : (
                          <ul className="space-y-0.5 text-[13px] text-ink-2">
                            {lines.map((l) => (
                              <li key={l}>{l}</li>
                            ))}
                          </ul>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} pageCount={pageCount} total={total} noun={["entry", "entries"]} href={(p) => `/admin/audit${serializeAuditQuery({ ...query, page: p })}`} />
      </Card>
    </div>
  );
}
