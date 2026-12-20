import {
  banSchema,
  describeAuditMetadata,
  EMPTY_USER_QUERY,
  parseAuditQuery,
  parseUserQuery,
  roleSchema,
  serializeAuditQuery,
  serializeUserQuery,
} from "@/lib/admin";

describe("admin user list URL state", () => {
  it("round-trips, omitting defaults", () => {
    const q = { q: "ayesha", role: "ADMIN" as const, status: "BANNED" as const, sort: "name" as const, page: 2 };
    const qs = serializeUserQuery(q);
    expect(qs).toBe("?q=ayesha&role=ADMIN&status=BANNED&sort=name&page=2");
    expect(parseUserQuery(new URLSearchParams(qs))).toEqual(q);
    expect(serializeUserQuery(EMPTY_USER_QUERY)).toBe("");
  });

  it("ignores unknown roles, statuses, sorts and bad page numbers; caps search length", () => {
    const parsed = parseUserQuery({ role: "SUPERUSER", status: "DELETED", sort: "salary", page: "-3", q: "x".repeat(300) });
    expect(parsed).toEqual({ ...EMPTY_USER_QUERY, q: "x".repeat(100) });
    expect(parseUserQuery({ page: "1.5" }).page).toBe(1);
  });
});

describe("audit log URL state", () => {
  it("accepts only known actions", () => {
    expect(parseAuditQuery({ action: "ROLE_CHANGED", page: "3" })).toEqual({ action: "ROLE_CHANGED", page: 3 });
    expect(parseAuditQuery({ action: "$where" })).toEqual({ action: "", page: 1 });
    expect(serializeAuditQuery({ action: "USER_BANNED", page: 1 })).toBe("?action=USER_BANNED");
  });
});

describe("admin inputs", () => {
  it("normalises ban reasons and limits their length", () => {
    expect(banSchema.parse({ reason: "  too   many\nspam  " })).toEqual({ reason: "too many spam" });
    expect(banSchema.safeParse({ reason: "x".repeat(201) }).success).toBe(false);
    expect(banSchema.parse({ reason: "" })).toEqual({ reason: "" });
  });

  it("accepts only the two real roles", () => {
    expect(roleSchema.safeParse({ role: "ADMIN" }).success).toBe(true);
    expect(roleSchema.safeParse({ role: "admin" }).success).toBe(false);
    expect(roleSchema.safeParse({ role: "OWNER" }).success).toBe(false);
  });
});

describe("audit details", () => {
  it("describes each kind of entry in plain words", () => {
    expect(describeAuditMetadata("USER_BANNED", { reason: "Spam", previousRole: "ADMIN" })).toEqual([
      "Reason: Spam",
      "The account was an administrator",
    ]);
    expect(describeAuditMetadata("USER_BANNED", { reason: null })).toEqual(["No reason given"]);
    expect(describeAuditMetadata("ROLE_CHANGED", { from: "CONSUMER", to: "ADMIN" })).toEqual(["Role: Consumer → Administrator"]);
    expect(describeAuditMetadata("CATEGORY_UPDATED", { before: { name: "Pets", color: "#000" }, after: { name: "Animals", color: "#000" } })).toEqual([
      "Name: Pets → Animals",
    ]);
    expect(describeAuditMetadata("ADMIN_BOOTSTRAPPED", { via: "cli", change: "created" })).toEqual(["Account created from the command line"]);
  });

  it("copes with missing or malformed metadata", () => {
    expect(describeAuditMetadata("USER_UNBANNED", null)).toEqual([]);
    expect(describeAuditMetadata("CATEGORY_CREATED", ["nope"])).toEqual([]);
    expect(describeAuditMetadata("CATEGORY_CREATED", { name: 42 })).toEqual(["Name: 42"]);
  });
});
