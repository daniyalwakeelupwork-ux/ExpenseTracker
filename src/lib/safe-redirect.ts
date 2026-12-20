const FALLBACK = "/dashboard";

/**
 * Turn an untrusted `callbackUrl` into a same-site path. Anything that could
 * leave the site (absolute URLs to other hosts, `//host`, `/\host`) is reduced
 * to its path or replaced with the fallback, preventing open redirects.
 */
export function safeRedirectPath(value: unknown, fallback = FALLBACK): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return fallback;
  // Protocol-relative and backslash forms point at other hosts: reject outright.
  if (/^[\\/]{2}/.test(value) || /^\/\\/.test(value)) return fallback;
  let path: string;
  try {
    const url = new URL(value, "http://internal.invalid");
    path = `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return fallback;
  // Never bounce back into the auth pages.
  if (path === "/login" || path.startsWith("/login?") || path === "/register" || path.startsWith("/api/auth")) {
    return fallback;
  }
  return path;
}
