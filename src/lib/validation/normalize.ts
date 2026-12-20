/** Canonical form for email addresses: trimmed and lower-cased. */
export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Collapse internal whitespace in display names. */
export function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}
