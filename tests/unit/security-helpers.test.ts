import { safeRedirectPath } from "@/lib/safe-redirect";
import { registerServerSchema } from "@/lib/validation/auth";
import { rateLimit, resetRateLimits } from "@/server/rate-limit";

describe("safeRedirectPath", () => {
  it.each([
    ["/expenses?page=2", "/expenses?page=2"],
    ["http://localhost:3000/budgets", "/budgets"],
    ["https://evil.example/phish", "/phish"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["javascript:alert(1)", "/dashboard"],
    ["/login", "/dashboard"],
    ["", "/dashboard"],
    [undefined, "/dashboard"],
  ])("%s → %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("registerServerSchema", () => {
  it("normalises email and name and strips unknown fields such as role", () => {
    const parsed = registerServerSchema.parse({
      name: "  Ali   Raza ",
      email: " Ali@Example.COM ",
      password: "Strong123",
      confirmPassword: "Strong123",
      role: "ADMIN",
    });
    expect(parsed).toEqual({ name: "Ali Raza", email: "ali@example.com", password: "Strong123", confirmPassword: "Strong123" });
  });
});

describe("rateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows up to the limit, then blocks until the window resets", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, t).ok).toBe(true);
    expect(rateLimit("k", 3, 1000, t + 10).ok).toBe(false);
    expect(rateLimit("k", 3, 1000, t + 1001).ok).toBe(true);
  });
});
