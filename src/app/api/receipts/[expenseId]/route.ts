import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { getExpenseForUser } from "@/server/expenses";
import { readReceipt } from "@/server/receipts";

export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/**
 * Serve a receipt to its owner only. Another user's expense id gets the same
 * 404 as a missing one, so ids can't be probed.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/receipts/[expenseId]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to view receipts", { status: 401, headers: { "Cache-Control": "no-store" } });

  const { expenseId } = await ctx.params;
  const expense = await getExpenseForUser(db, user.id, expenseId);
  if (!expense?.receiptPath || !expense.receiptMime) return notFound();

  let file: Buffer;
  try {
    file = await readReceipt(expense.receiptPath, user.id);
  } catch {
    return notFound();
  }

  const download = request.nextUrl.searchParams.get("download") === "1";
  const name = expense.receiptName ?? "receipt";
  const asciiName = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const isImage = expense.receiptMime.startsWith("image/");

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": expense.receiptMime,
      "Content-Length": String(file.byteLength),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Images are shown in a fully locked-down document. PDFs are left to the
      // browser's built-in viewer, which a sandbox policy would block.
      ...(isImage ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } : {}),
    },
  });
}
