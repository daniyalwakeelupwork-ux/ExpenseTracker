/**
 * RFC 4180 CSV with protection against spreadsheet formula injection: a cell
 * that starts with = + - @ or a tab or carriage return is prefixed with an
 * apostrophe, so a title like "=HYPERLINK(...)" opens as plain text.
 * Plain numbers (including negatives) are left alone so they stay numeric.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  const isNumber = typeof value === "number" || /^-?\d+(\.\d+)?$/.test(s);
  if (!isNumber && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  // The byte-order mark helps Excel open UTF-8 (e.g. Urdu category names) correctly.
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
