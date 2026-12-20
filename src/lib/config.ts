/** Time zone used to decide what "today" is. Set APP_TIMEZONE (IANA name) in .env. */
export function appTimeZone() {
  const tz = process.env.APP_TIMEZONE || "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/**
 * The component showcase at /design-system is a development aid. It is
 * available while developing; a production build hides it (404) unless
 * ENABLE_DESIGN_SYSTEM=true is set, which only the end-to-end tests do.
 */
export function designSystemEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.ENABLE_DESIGN_SYSTEM === "true";
}
