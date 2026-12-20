import { pageWindow } from "@/components/expenses/expense-browser";
import {
  activeFilterCount,
  EMPTY_EXPENSE_QUERY,
  parseExpenseQuery,
  serializeExpenseQuery,
} from "@/lib/expense-query";
import { checkReceiptFile, formatFileSize } from "@/lib/receipts";
import { categoryFormSchema } from "@/lib/validation/category";
import { escapeRegex } from "@/server/expenses";
import { detectReceiptType, sanitizeFileName } from "@/server/receipts";

vi.mock("@/actions/expenses", () => ({ deleteExpenseAction: vi.fn() }));
vi.mock("@/server/db", () => ({ db: {} }));

describe("expense list URL state", () => {
  it("round-trips through the query string, omitting defaults", () => {
    const query = { ...EMPTY_EXPENSE_QUERY, q: "rice & beans", method: "CASH" as const, from: "2026-12-01", sort: "highest" as const, page: 3 };
    const qs = serializeExpenseQuery(query);
    expect(qs).toBe("?q=rice+%26+beans&method=CASH&from=2026-12-01&sort=highest&page=3");
    expect(parseExpenseQuery(new URLSearchParams(qs))).toEqual(query);
    expect(serializeExpenseQuery(EMPTY_EXPENSE_QUERY)).toBe("");
  });

  it("uses the first value of repeated parameters and caps search length", () => {
    const parsed = parseExpenseQuery({ q: ["a".repeat(150), "b"], size: "50" });
    expect(parsed.q).toHaveLength(100);
    expect(parsed.size).toBe(50);
  });

  it("counts narrowing filters but not search or sort", () => {
    expect(activeFilterCount({ ...EMPTY_EXPENSE_QUERY, q: "x", sort: "oldest" })).toBe(0);
    expect(activeFilterCount({ ...EMPTY_EXPENSE_QUERY, method: "CASH", min: "5", to: "2026-01-01" })).toBe(3);
  });
});

describe("pageWindow", () => {
  it.each([
    [1, 1, [1]],
    [3, 7, [1, 2, 3, 4, 5, 6, 7]],
    [1, 20, [1, 2, null, 20]],
    [10, 20, [1, null, 9, 10, 11, null, 20]],
    [20, 20, [1, null, 19, 20]],
    [3, 20, [1, 2, 3, 4, null, 20]],
  ])("page %i of %i", (page, count, expected) => {
    expect(pageWindow(page, count)).toEqual(expected);
  });
});

describe("receipt checks", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);

  it("identifies allowed types by signature", () => {
    expect(detectReceiptType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectReceiptType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectReceiptType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectReceiptType(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
  });

  it("rejects everything else, including SVG, HTML and executables", () => {
    expect(detectReceiptType(new TextEncoder().encode("<svg xmlns=..."))).toBeNull();
    expect(detectReceiptType(new TextEncoder().encode("<!doctype html>"))).toBeNull();
    expect(detectReceiptType(bytes(0x4d, 0x5a))).toBeNull();
    expect(detectReceiptType(new TextEncoder().encode("RIFF\0\0\0\0AVI "))).toBeNull();
    expect(detectReceiptType(new Uint8Array())).toBeNull();
  });

  it.each([
    ["C:\\Users\\me\\Desktop\\bill.JPG", "image/jpeg", "bill.jpg"],
    ["../../etc/passwd", "image/png", "passwd.png"],
    ["invoice.pdf.exe", "application/pdf", "invoice.pdf.pdf"],
    ["...", "image/png", "receipt.png"],
    ['a<b>:"c|?*.png', "image/png", "abc.png"],
  ] as const)("sanitises %s", (name, mime, expected) => {
    expect(sanitizeFileName(name, mime)).toBe(expected);
  });

  it("gives early feedback in the browser", () => {
    expect(checkReceiptFile({ size: 0, type: "image/png" })).toMatch(/empty/);
    expect(checkReceiptFile({ size: 6 * 1024 * 1024, type: "image/png" })).toMatch(/5 MB/);
    expect(checkReceiptFile({ size: 100, type: "image/gif" })).toMatch(/JPG, PNG, WebP or PDF/);
    expect(checkReceiptFile({ size: 100, type: "application/pdf" })).toBeNull();
    expect(formatFileSize(1536)).toBe("2 KB");
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });
});

describe("search escaping", () => {
  it("escapes every regular-expression metacharacter", () => {
    const special = ".*+?^${}()|[]\\";
    const escaped = escapeRegex(special);
    expect(new RegExp(escaped).test(special)).toBe(true);
    expect(new RegExp(`^${escapeRegex("a.c")}$`).test("abc")).toBe(false);
  });
});

describe("category form", () => {
  it("normalises spacing and accepts international names", () => {
    expect(categoryFormSchema.parse({ name: "  Café   & Bakery ", color: "#0f766e" })).toEqual({
      name: "Café & Bakery",
      color: "#0f766e",
    });
    expect(categoryFormSchema.safeParse({ name: "بچوں کی فیس", color: "#0f766e" }).success).toBe(true);
  });

  it("rejects markup, empty names and colours outside the palette", () => {
    expect(categoryFormSchema.safeParse({ name: "<b>x</b>", color: "#0f766e" }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ name: "   ", color: "#0f766e" }).success).toBe(false);
    expect(categoryFormSchema.safeParse({ name: "Pets", color: "#ff0000" }).success).toBe(false);
  });
});
