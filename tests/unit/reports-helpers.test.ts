import { csvCell, toCsv } from "@/lib/csv";
import { parseDateOnly } from "@/lib/dates";
import { MAX_RANGE_DAYS, parseReportFilters, presetRange, serializeReportFilters } from "@/lib/report-query";
import { pdfSafe } from "@/server/report-export";

const d = (s: string) => parseDateOnly(s)!;
const iso = (r: { from: Date; to: Date }) => [r.from.toISOString().slice(0, 10), r.to.toISOString().slice(0, 10)];
const TODAY = d("2026-12-13");
const CATEGORY = "64b7f0c2a1b2c3d4e5f60718";

describe("report date presets", () => {
  it("resolves each preset relative to today, inclusive of today", () => {
    expect(iso(presetRange("this_month", TODAY))).toEqual(["2026-12-01", "2026-12-13"]);
    expect(iso(presetRange("last_month", TODAY))).toEqual(["2026-11-01", "2026-11-30"]);
    expect(iso(presetRange("last_3_months", TODAY))).toEqual(["2026-10-01", "2026-12-13"]);
    expect(iso(presetRange("last_6_months", TODAY))).toEqual(["2026-07-01", "2026-12-13"]);
    expect(iso(presetRange("this_year", TODAY))).toEqual(["2026-01-01", "2026-12-13"]);
    expect(iso(presetRange("last_12_months", TODAY))).toEqual(["2026-01-01", "2026-12-13"]);
  });

  it("handles a last month across a year boundary", () => {
    expect(iso(presetRange("last_month", d("2027-01-05")))).toEqual(["2026-12-01", "2026-12-31"]);
  });
});

describe("report filters from the URL", () => {
  it("defaults to the last six months with no other filters", () => {
    expect(parseReportFilters({}, TODAY)).toEqual({ preset: "last_6_months", from: "2026-07-01", to: "2026-12-13", category: "", method: "" });
  });

  it("accepts a custom range and swaps it when given backwards", () => {
    const f = parseReportFilters({ range: "custom", from: "2026-03-31", to: "2026-03-01" }, TODAY);
    expect(f).toMatchObject({ preset: "custom", from: "2026-03-01", to: "2026-03-31" });
  });

  it("falls back to the default preset when a custom range is missing or invalid", () => {
    for (const params of [{ range: "custom" }, { range: "custom", from: "2026-02-30", to: "2026-03-01" }, { range: "custom", from: "1900-01-01", to: "2026-01-01" }]) {
      expect(parseReportFilters(params, TODAY)).toMatchObject({ preset: "last_6_months", from: "2026-07-01" });
    }
  });

  it("limits very long custom ranges", () => {
    const f = parseReportFilters({ range: "custom", from: "2000-01-01", to: "2026-12-31" }, TODAY);
    const days = (d(f.to).getTime() - d(f.from).getTime()) / 86_400_000;
    expect(days).toBe(MAX_RANGE_DAYS);
    expect(f.to).toBe("2026-12-31");
  });

  it("drops unknown presets, malformed category ids and unknown payment methods", () => {
    const f = parseReportFilters({ range: "forever", category: "../../etc", method: "BITCOIN" }, TODAY);
    expect(f).toMatchObject({ preset: "last_6_months", category: "", method: "" });
  });

  it("round-trips through the query string, omitting defaults", () => {
    const f = parseReportFilters({ range: "custom", from: "2026-01-01", to: "2026-06-30", category: CATEGORY, method: "CASH" }, TODAY);
    const qs = serializeReportFilters(f);
    expect(qs).toBe(`range=custom&from=2026-01-01&to=2026-06-30&category=${CATEGORY}&method=CASH`);
    expect(parseReportFilters(new URLSearchParams(qs), TODAY)).toEqual(f);
    expect(serializeReportFilters(parseReportFilters({}, TODAY))).toBe("");
    expect(serializeReportFilters(parseReportFilters({ range: "this_month" }, TODAY))).toBe("range=this_month");
  });
});

describe("CSV", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell(null)).toBe("");
  });

  it("neutralises spreadsheet formulas but leaves numbers numeric", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+92 300")).toBe("'+92 300");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell("-cmd")).toBe("'-cmd");
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell(1250)).toBe("1250");
  });

  it("starts with a byte-order mark and uses CRLF line endings", () => {
    const csv = toCsv([["a", "b"], ["چائے", 1]]);
    expect(csv).toBe("﻿a,b\r\nچائے,1\r\n");
  });
});

describe("PDF text", () => {
  it("maps typographic characters and replaces what the PDF font cannot print", () => {
    expect(pdfSafe("“Food” – Rs 1,000 · ‘ok’…")).toBe('"Food" - Rs 1,000 - \'ok\'...');
    expect(pdfSafe("Café")).toBe("Café");
    expect(pdfSafe("چائے")).toBe("????");
  });
});
