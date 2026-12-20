import type { NextRequest } from "next/server";
import { appTimeZone } from "@/lib/config";
import { todayInTimeZone } from "@/lib/dates";
import { parseReportFilters } from "@/lib/report-query";
import { getCurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { rateLimit } from "@/server/rate-limit";
import { buildReportCsv, buildReportPdf, exportFileName } from "@/server/report-export";
import { getReport, MAX_EXPORT_ROWS } from "@/server/reports";

export const dynamic = "force-dynamic";

const text = (status: number, body: string) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * Download the signed-in user's report as CSV or PDF. The filters are the
 * same URL parameters as the reports page; the owner always comes from the
 * session, so only the user's own expenses can ever be exported.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return text(401, "Sign in to export reports.");

  const params = request.nextUrl.searchParams;
  const format = params.get("format");
  if (format !== "csv" && format !== "pdf") return text(400, "Choose a format: csv or pdf.");
  if (!rateLimit(`report-export:${user.id}`, 20, 60_000).ok) return text(429, "Too many exports. Please wait a minute.");

  const tz = appTimeZone();
  const filters = parseReportFilters(params, todayInTimeZone(tz));
  const report = await getReport(db, user.id, filters, { transactions: MAX_EXPORT_ROWS + 1 });
  if (report.transactions.length > MAX_EXPORT_ROWS) {
    return text(413, `This report has more than ${MAX_EXPORT_ROWS.toLocaleString("en-US")} expenses. Choose a shorter date range.`);
  }

  const meta = { userName: user.name, userEmail: user.email, currency: user.currency, generatedAt: new Date(), timeZone: tz };
  const name = exportFileName(report, format);
  const headers = {
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };

  if (format === "csv") {
    return new Response(buildReportCsv(report, meta), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  const pdf = buildReportPdf(report, meta);
  return new Response(pdf as BodyInit, {
    headers: { ...headers, "Content-Type": "application/pdf", "Content-Length": String(pdf.byteLength) },
  });
}
