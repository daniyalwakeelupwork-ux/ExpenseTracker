import "server-only";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { toCsv } from "@/lib/csv";
import { paymentMethodLabel } from "@/lib/expense-options";
import { formatLongDate, formatMonthKeyLong } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Report } from "./reports";

export type ExportMeta = {
  userName: string;
  userEmail: string;
  currency: string;
  generatedAt: Date;
  timeZone: string;
};

export function describeFilters(report: Report) {
  const parts = [
    report.categoryName ? `Category: ${report.categoryName}` : "All categories",
    report.filters.method ? `Payment method: ${paymentMethodLabel(report.filters.method)}` : "All payment methods",
  ];
  return parts.join(" · ");
}

export function periodLabel(report: Report) {
  return `${formatLongDate(report.filters.from)} to ${formatLongDate(report.filters.to)}`;
}

export function exportFileName(report: Report, ext: "csv" | "pdf") {
  return `expense-tracker-report-${report.filters.from}-to-${report.filters.to}.${ext}`;
}

const decimal = (minor: number) => (minor / 100).toFixed(2);

function generatedLabel(meta: ExportMeta) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: meta.timeZone,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(meta.generatedAt);
}

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

/**
 * A few labelled lines on top (title, period, filters, totals), then one row
 * per transaction. Amounts are plain decimals in a column headed with the
 * currency code, so spreadsheets treat them as numbers; formatted totals are
 * given alongside.
 */
export function buildReportCsv(report: Report, meta: ExportMeta) {
  const s = report.summary;
  const rows: (string | number)[][] = [
    ["EXPENSE TRACKER expense report"],
    ["Period", periodLabel(report)],
    ["Filters", describeFilters(report)],
    ["Prepared for", `${meta.userName} <${meta.userEmail}>`],
    ["Generated", `${generatedLabel(meta)} (${meta.timeZone})`],
    ["Currency", meta.currency],
    ["Total", formatMoney(s.totalMinor, meta.currency)],
    ["Transactions", s.count],
    ["Average per expense", formatMoney(s.averageMinor, meta.currency)],
    [],
    ["Date", "Title", "Category", "Payment method", `Amount (${meta.currency})`, "Notes"],
    ...report.transactions.map((t) => [
      t.date,
      t.title,
      t.category.name,
      paymentMethodLabel(t.paymentMethod),
      decimal(t.amountMinor),
      t.notes ?? "",
    ]),
    ["", "Total", "", "", decimal(s.totalMinor), ""],
  ];
  return toCsv(rows);
}

/* ------------------------------------------------------------------ */
/* PDF                                                                 */
/* ------------------------------------------------------------------ */

/**
 * jsPDF's built-in fonts only cover Western European characters. Common
 * typographic characters are mapped to plain equivalents; anything else
 * (for example an Urdu category name) is replaced with "?" rather than
 * printed as garbage. The CSV export keeps every character.
 */
export function pdfSafe(text: string) {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[  ]/g, " ")
    .replace(/·/g, "-")
    .replace(/[^\x20-\x7e¡-ÿ]/g, "?");
}

function money(minor: number, currency: string) {
  const formatted = pdfSafe(formatMoney(minor, currency));
  // Fall back to the currency code if the symbol can't be printed.
  return formatted.includes("?") ? `${currency} ${(minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : formatted;
}

const INK: [number, number, number] = [28, 32, 30];
const MUTED: [number, number, number] = [106, 110, 103];
const LINE: [number, number, number] = [227, 221, 208];
const PINE: [number, number, number] = [19, 55, 41];
const PAPER: [number, number, number] = [246, 244, 238];

export function buildReportPdf(report: Report, meta: ExportMeta): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  const M = 44;
  const width = doc.internal.pageSize.getWidth();
  const c = (minor: number) => money(minor, meta.currency);
  const s = report.summary;

  doc.setProperties({ title: "EXPENSE TRACKER expense report", subject: periodLabel(report), creator: "EXPENSE TRACKER" });

  // Header
  doc.setFillColor(...PINE);
  doc.roundedRect(M, M - 6, 18, 18, 4, 4, "F");
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...INK).text("EXPENSE TRACKER", M + 26, M + 7);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
  doc.text(pdfSafe(`Generated ${generatedLabel(meta)}`), width - M, M + 7, { align: "right" });

  doc.setFont("times", "normal").setFontSize(24).setTextColor(...INK).text("Expense report", M, M + 52);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  doc.text(pdfSafe(periodLabel(report)), M, M + 72);
  doc.text(pdfSafe(describeFilters(report)), M, M + 86);
  doc.text(pdfSafe(`Prepared for ${meta.userName} (${meta.userEmail})`), M, M + 100);

  // Summary
  const tiles: [string, string, string][] = [
    ["Total spent", c(s.totalMinor), `${s.count} ${s.count === 1 ? "transaction" : "transactions"}`],
    ["Average per expense", c(s.averageMinor), `${c(s.perDayMinor)} per day over ${s.days} days`],
    ["Highest", report.highest ? c(report.highest.amountMinor) : "-", report.highest ? pdfSafe(`${report.highest.title}, ${report.highest.date}`) : "No expenses"],
    ["Lowest", report.lowest ? c(report.lowest.amountMinor) : "-", report.lowest ? pdfSafe(`${report.lowest.title}, ${report.lowest.date}`) : "No expenses"],
  ];
  const tileW = (width - M * 2 - 12) / 2;
  tiles.forEach(([label, value, hint], i) => {
    const x = M + (i % 2) * (tileW + 12);
    const y = M + 122 + Math.floor(i / 2) * 66;
    doc.setDrawColor(...LINE).setFillColor(...PAPER).roundedRect(x, y, tileW, 56, 6, 6, "FD");
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...MUTED).text(label.toUpperCase(), x + 12, y + 16);
    doc.setFont("helvetica", "bold").setFontSize(14).setTextColor(...INK).text(value, x + 12, y + 34);
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...MUTED);
    doc.text(doc.splitTextToSize(hint, tileW - 24)[0] ?? "", x + 12, y + 47);
  });

  const tableStyle = {
    theme: "plain" as const,
    margin: { left: M, right: M },
    styles: { font: "helvetica", fontSize: 9, textColor: INK, cellPadding: { top: 5, bottom: 5, left: 6, right: 6 }, lineColor: LINE },
    headStyles: { fontStyle: "bold" as const, textColor: MUTED, fontSize: 8, fillColor: PAPER },
    bodyStyles: { lineWidth: { bottom: 0.5 } },
    footStyles: { fontStyle: "bold" as const, fillColor: PAPER },
  };
  const heading = (text: string, y: number) => {
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...INK).text(text, M, y);
    return y + 8;
  };
  const after = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 26;

  const share = (minor: number) => {
    const pct = s.totalMinor > 0 ? Math.round((minor / s.totalMinor) * 100) : 0;
    return pct === 0 && minor > 0 ? "<1%" : `${pct}%`;
  };
  // columnStyles only reach body cells; align the headers and footers of numeric columns too.
  const rightAlign = (...cols: number[]) => ({
    didParseCell: (data: { column: { index: number }; cell: { styles: { halign: string } } }) => {
      if (cols.includes(data.column.index)) data.cell.styles.halign = "right";
    },
  });
  let y = M + 270;

  autoTable(doc, {
    ...tableStyle,
    startY: heading("Spending by category", y),
    head: [["Category", "Transactions", "Amount", "Share"]],
    body: report.byCategory.length
      ? report.byCategory.map((r) => [pdfSafe(r.name), String(r.count), c(r.totalMinor), share(r.totalMinor)])
      : [["No expenses in this period", "", "", ""]],
    ...rightAlign(1, 2, 3),
  });
  y = after();

  autoTable(doc, {
    ...tableStyle,
    startY: heading("Spending by payment method", y),
    head: [["Payment method", "Transactions", "Amount", "Share"]],
    body: report.byMethod.length
      ? report.byMethod.map((r) => [r.label, String(r.count), c(r.totalMinor), share(r.totalMinor)])
      : [["No expenses in this period", "", "", ""]],
    ...rightAlign(1, 2, 3),
  });
  y = after();

  autoTable(doc, {
    ...tableStyle,
    startY: heading("Monthly trend", y),
    head: [["Month", "Transactions", "Amount"]],
    body: report.monthly.map((m) => [formatMonthKeyLong(m.month), String(m.count), c(m.totalMinor)]),
    ...rightAlign(1, 2),
  });
  y = after();

  autoTable(doc, {
    ...tableStyle,
    startY: heading(`Transactions (${s.count})`, y),
    head: [["Date", "Title", "Category", "Payment method", "Amount"]],
    body: report.transactions.length
      ? report.transactions.map((t) => [t.date, pdfSafe(t.title), pdfSafe(t.category.name), paymentMethodLabel(t.paymentMethod), c(t.amountMinor)])
      : [["", "No expenses in this period", "", "", ""]],
    foot: [["", "Total", "", "", c(s.totalMinor)]],
    showFoot: "lastPage",
    columnStyles: { 0: { cellWidth: 64 }, 1: { cellWidth: "auto" }, 4: { cellWidth: 92 } },
    ...rightAlign(4),
  });

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
    const h = doc.internal.pageSize.getHeight();
    doc.text("EXPENSE TRACKER expense report", M, h - 24);
    doc.text(`Page ${i} of ${pages}`, width - M, h - 24, { align: "right" });
  }

  return new Uint8Array(doc.output("arraybuffer"));
}
