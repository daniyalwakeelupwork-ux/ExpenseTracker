import { afterEach, vi } from "vitest";
import { appTimeZone, designSystemEnabled } from "@/lib/config";

afterEach(() => vi.unstubAllEnvs());

describe("design system page", () => {
  it("is available while developing", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DESIGN_SYSTEM", "");
    expect(designSystemEnabled()).toBe(true);
  });

  it("is hidden in production unless explicitly enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DESIGN_SYSTEM", "");
    expect(designSystemEnabled()).toBe(false);
    vi.stubEnv("ENABLE_DESIGN_SYSTEM", "1");
    expect(designSystemEnabled()).toBe(false);
    vi.stubEnv("ENABLE_DESIGN_SYSTEM", "true");
    expect(designSystemEnabled()).toBe(true);
  });
});

describe("time zone setting", () => {
  it("falls back to UTC for an invalid zone", () => {
    vi.stubEnv("APP_TIMEZONE", "Mars/Olympus_Mons");
    expect(appTimeZone()).toBe("UTC");
    vi.stubEnv("APP_TIMEZONE", "Asia/Karachi");
    expect(appTimeZone()).toBe("Asia/Karachi");
  });
});
