import "server-only";
import bcrypt from "bcryptjs";

/**
 * bcrypt work factor. bcryptjs runs on the main thread, so each hash blocks the
 * server for its duration (~230 ms at 11 on a typical laptop). 11 is above the
 * OWASP minimum of 10; raise it with BCRYPT_COST on faster hardware (max 14).
 * Existing hashes always verify, whatever their cost.
 */
export const BCRYPT_COST = Math.min(14, Math.max(10, Number(process.env.BCRYPT_COST) || 11));

export function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

// A real bcrypt hash of a random value. Comparing against it when an email is
// unknown keeps response times similar, so timing doesn't reveal which emails exist.
let dummyHash: Promise<string> | undefined;
export function burnPasswordCheck(password: string) {
  dummyHash ??= bcrypt.hash(crypto.randomUUID(), BCRYPT_COST);
  return dummyHash.then((hash) => bcrypt.compare(password, hash)).then(() => false);
}
