/** Receipt upload rules shared by the browser (early feedback) and the server (enforcement). */

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export const RECEIPT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

export type ReceiptMime = keyof typeof RECEIPT_TYPES;

export const RECEIPT_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/** Quick check in the browser. The server re-checks the actual file contents. */
export function checkReceiptFile(file: { size: number; type: string }): string | null {
  if (file.size === 0) return "This file is empty.";
  if (file.size > RECEIPT_MAX_BYTES) return `Receipts can be up to ${formatFileSize(RECEIPT_MAX_BYTES)}.`;
  if (file.type && !(file.type in RECEIPT_TYPES)) return "Attach a JPG, PNG, WebP or PDF file.";
  return null;
}
