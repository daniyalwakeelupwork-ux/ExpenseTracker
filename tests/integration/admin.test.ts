import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { parseAuditQuery, parseUserQuery } from "@/lib/admin";
import { createSharedCategory, deleteSharedCategory, listSharedCategories, updateSharedCategory } from "@/server/admin/categories";
import { getAdminOverview, listAuditLogs } from "@/server/admin/overview";
import { banUser, changeRole, getUserDetail, listUsers, unbanUser } from "@/server/admin/users";
import { verifyCredentials } from "@/server/auth/credentials";
import { hashPassword } from "@/server/auth/password";
import { createCategory, deleteCategory, ensureDefaultCategories, listCategoriesForUser } from "@/server/categories";
import { db, resetDatabase } from "./helpers";

let admin: string;
let consumer: string;
let other: string;

async function user(name: string, email: string, role: "ADMIN" | "CONSUMER" = "CONSUMER") {
  return (await db.user.create({ data: { name, email, role, passwordHash: await hashPassword("Strong123") } })).id;
}

const audit = () => db.auditLog.findMany({ orderBy: { createdAt: "asc" } });

beforeEach(async () => {
  await resetDatabase();
  await ensureDefaultCategories(db);
  admin = await user("Ada Admin", "ada@example.com", "ADMIN");
  consumer = await user("Cora Consumer", "cora@example.com");
  other = await user("Omar (O.K.) Other", "omar+test@example.com");
});
afterAll(() => db.$disconnect());

describe("banning and unbanning", () => {
  it("bans an account, ends its sessions, blocks sign-in and records who did it", async () => {
    const before = await db.user.findUniqueOrThrow({ where: { id: consumer } });
    const result = await banUser(db, admin, consumer, { reason: "  Repeated   spam  " });
    expect(result).toMatchObject({ ok: true });

    const after = await db.user.findUniqueOrThrow({ where: { id: consumer } });
    expect(after.status).toBe("BANNED");
    expect(after.bannedReason).toBe("Repeated spam");
    expect(after.sessionVersion).toBe(before.sessionVersion + 1);
    expect(await verifyCredentials(db, "cora@example.com", "Strong123")).toEqual({ ok: false, reason: "banned" });

    const [log] = await audit();
    expect(log).toMatchObject({
      actorId: admin,
      actorEmail: "ada@example.com",
      action: "USER_BANNED",
      targetType: "User",
      targetId: consumer,
      targetLabel: "cora@example.com",
      metadata: { reason: "Repeated spam", previousRole: "CONSUMER" },
    });
  });

  it("unbans, clears the ban and lockout, and logs the old reason", async () => {
    await banUser(db, admin, consumer, { reason: "Spam" });
    await db.user.update({ where: { id: consumer }, data: { failedLoginAttempts: 7, lockedUntil: new Date(Date.now() + 60_000) } });
    expect(await unbanUser(db, admin, consumer)).toMatchObject({ ok: true });
    const u = await db.user.findUniqueOrThrow({ where: { id: consumer } });
    expect(u).toMatchObject({ status: "ACTIVE", bannedAt: null, bannedReason: null, failedLoginAttempts: 0, lockedUntil: null });
    expect((await verifyCredentials(db, "cora@example.com", "Strong123")).ok).toBe(true);
    expect((await audit()).map((l) => [l.action, l.metadata])).toEqual([
      ["USER_BANNED", { reason: "Spam", previousRole: "CONSUMER" }],
      ["USER_UNBANNED", { previousReason: "Spam" }],
    ]);
  });

  it("refuses invalid and pointless requests without logging anything", async () => {
    expect(await banUser(db, admin, admin, { reason: "" })).toEqual({ ok: false, error: "You can’t ban your own account." });
    expect(await banUser(db, admin, consumer, { reason: "x".repeat(201) })).toMatchObject({ ok: false, fieldErrors: { reason: expect.any(String) } });
    expect(await unbanUser(db, admin, consumer)).toEqual({ ok: false, error: "This account isn’t banned." });
    expect(await banUser(db, admin, "64b7f0c2a1b2c3d4e5f60718", { reason: "" })).toMatchObject({ ok: false, error: "This account no longer exists." });
    await banUser(db, admin, consumer, { reason: "" });
    expect(await banUser(db, admin, consumer, { reason: "" })).toEqual({ ok: false, error: "This account is already banned." });
    expect(await audit()).toHaveLength(1);
  });

  it("only lets active administrators act", async () => {
    expect(await banUser(db, consumer, other, { reason: "" })).toMatchObject({ ok: false, error: expect.stringContaining("administrator") });
    expect(await changeRole(db, consumer, consumer, { role: "ADMIN" })).toMatchObject({ ok: false });
    expect(await changeRole(db, consumer, other, { role: "ADMIN" })).toMatchObject({ ok: false, error: expect.stringContaining("administrator") });
    // A banned administrator can no longer act, even with an old session.
    const second = await user("Second Admin", "second@example.com", "ADMIN");
    await banUser(db, admin, second, { reason: "" });
    expect(await unbanUser(db, second, second)).toMatchObject({ ok: false, error: expect.stringContaining("administrator") });
    expect(await createSharedCategory(db, second, { name: "Pets", color: "#0f766e" })).toMatchObject({ ok: false });
    expect((await db.user.findUniqueOrThrow({ where: { id: other } })).role).toBe("CONSUMER");
  });
});

describe("roles and the last administrator", () => {
  it("promotes and demotes, logs the change and tells the person", async () => {
    expect(await changeRole(db, admin, consumer, { role: "ADMIN" })).toMatchObject({ ok: true });
    expect((await db.user.findUniqueOrThrow({ where: { id: consumer } })).role).toBe("ADMIN");
    expect(await changeRole(db, admin, consumer, { role: "CONSUMER" })).toMatchObject({ ok: true });
    expect((await audit()).map((l) => l.metadata)).toEqual([
      { from: "CONSUMER", to: "ADMIN" },
      { from: "ADMIN", to: "CONSUMER" },
    ]);
    const notices = await db.notification.findMany({ where: { userId: consumer, type: "SYSTEM" }, orderBy: { createdAt: "asc" } });
    expect(notices.map((n) => n.title)).toEqual(["You’re now an administrator", "Your administrator access was removed"]);
  });

  it("refuses a role the account already has, unknown roles and changing your own role", async () => {
    expect(await changeRole(db, admin, consumer, { role: "CONSUMER" })).toMatchObject({ ok: false, error: "This account is already a consumer." });
    expect(await changeRole(db, admin, consumer, { role: "SUPERUSER" })).toEqual({ ok: false, error: "Choose a role." });
    expect(await changeRole(db, admin, admin, { role: "CONSUMER" })).toMatchObject({ ok: false, error: expect.stringContaining("your own role") });
  });

  it("never removes the last active administrator, even when two admins act at the same moment", async () => {
    const second = await user("Second Admin", "second@example.com", "ADMIN");
    // Each demotes the other simultaneously. Only one can succeed.
    const results = await Promise.all([
      changeRole(db, admin, second, { role: "CONSUMER" }),
      changeRole(db, second, admin, { role: "CONSUMER" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })).toBe(1);

    // Same with bans.
    const third = await user("Third Admin", "third@example.com", "ADMIN");
    const remaining = (await db.user.findFirstOrThrow({ where: { role: "ADMIN", status: "ACTIVE", NOT: { id: third } } })).id;
    const bans = await Promise.all([banUser(db, remaining, third, { reason: "" }), banUser(db, third, remaining, { reason: "" })]);
    expect(bans.filter((r) => r.ok)).toHaveLength(1);
    expect(await db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })).toBe(1);
  });

  it("explains why the last administrator can't be banned", async () => {
    const second = await user("Second Admin", "second@example.com", "ADMIN");
    await banUser(db, admin, second, { reason: "" }); // fine: Ada remains
    // Ada can't act on herself, and nobody else is an active admin, so promote someone to test the guard directly.
    await changeRole(db, admin, consumer, { role: "ADMIN" });
    await banUser(db, consumer, admin, { reason: "" });
    expect(await banUser(db, consumer, consumer, { reason: "" })).toMatchObject({ ok: false });
    expect(await db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })).toBe(1);
  });
});

describe("user list and details", () => {
  it("searches by name or email, treating special characters literally", async () => {
    const q = (params: Record<string, string>) => listUsers(db, parseUserQuery(params));
    expect((await q({ q: "CORA" })).rows.map((r) => r.email)).toEqual(["cora@example.com"]);
    expect((await q({ q: "omar+test" })).rows.map((r) => r.email)).toEqual(["omar+test@example.com"]);
    expect((await q({ q: "(O.K.)" })).rows).toHaveLength(1);
    expect((await q({ q: ".*" })).rows).toHaveLength(0);
    expect((await q({ role: "ADMIN" })).rows.map((r) => r.email)).toEqual(["ada@example.com"]);
    await banUser(db, admin, other, { reason: "" });
    expect((await q({ status: "BANNED" })).rows.map((r) => r.email)).toEqual(["omar+test@example.com"]);
    expect((await q({ sort: "name" })).rows.map((r) => r.name)).toEqual(["Ada Admin", "Cora Consumer", "Omar (O.K.) Other"]);
  });

  it("never exposes password hashes, and shows counts rather than records", async () => {
    const list = await listUsers(db, parseUserQuery({}));
    expect(JSON.stringify(list)).not.toContain("passwordHash");
    expect(JSON.stringify(list)).not.toContain("$2");
    const detail = await getUserDetail(db, consumer);
    expect(detail?.user).not.toHaveProperty("passwordHash");
    expect(detail?.counts).toEqual({ expenses: 0, budgets: 0, categories: 0 });
    expect(await getUserDetail(db, "not-an-id")).toBeNull();
  });

  it("summarises the whole system for the overview", async () => {
    await banUser(db, admin, other, { reason: "" });
    await createCategory(db, consumer, { name: "Pets", color: "#0f766e" });
    const o = await getAdminOverview(db);
    expect(o.users).toMatchObject({ total: 3, active: 2, banned: 1, admins: 1, new30: 3 });
    expect(o.categories).toMatchObject({ shared: 11, personal: 1 });
    expect(o.expenses.total).toBe(0);
    expect(o.recentActivity.map((a) => a.action)).toEqual(["USER_BANNED"]);
  });
});

describe("shared categories", () => {
  it("creates, renames and recolours them for everyone, with an audit trail", async () => {
    await createCategory(db, consumer, { name: "Pets", color: "#be185d" });
    const created = await createSharedCategory(db, admin, { name: "  pets ", color: "#0f766e" });
    expect(created).toMatchObject({ ok: true, message: expect.stringContaining("1 person has a personal category also called") });
    expect((await listCategoriesForUser(db, other)).map((c) => c.name)).toContain("pets");

    const id = (await db.category.findFirstOrThrow({ where: { isSystem: true, nameKey: "pets" } })).id;
    expect(await updateSharedCategory(db, admin, id, { name: "Pets & animals", color: "#1d4ed8" })).toMatchObject({ ok: true });
    expect(await updateSharedCategory(db, admin, id, { name: "Pets & animals", color: "#1d4ed8" })).toEqual({ ok: true, message: "No changes to save." });
    expect((await audit()).map((l) => [l.action, l.metadata])).toEqual([
      ["CATEGORY_CREATED", { name: "pets", color: "#0f766e" }],
      ["CATEGORY_UPDATED", { before: { name: "pets", color: "#0f766e" }, after: { name: "Pets & animals", color: "#1d4ed8" } }],
    ]);
  });

  it("rejects duplicate names, invalid input and renaming Other", async () => {
    expect(await createSharedCategory(db, admin, { name: "FOOD", color: "#0f766e" })).toMatchObject({ ok: false, fieldErrors: { name: expect.stringContaining("already") } });
    expect(await createSharedCategory(db, admin, { name: "<script>", color: "#0f766e" })).toMatchObject({ ok: false, fieldErrors: { name: expect.any(String) } });
    expect(await createSharedCategory(db, admin, { name: "Pets", color: "red" })).toMatchObject({ ok: false, fieldErrors: { color: expect.any(String) } });
    const other = (await db.category.findFirstOrThrow({ where: { isSystem: true, nameKey: "other" } })).id;
    const food = (await db.category.findFirstOrThrow({ where: { isSystem: true, nameKey: "food" } })).id;
    expect(await updateSharedCategory(db, admin, other, { name: "Misc", color: "#57534e" })).toMatchObject({ ok: false, error: expect.stringContaining("can’t be renamed") });
    expect(await updateSharedCategory(db, admin, other, { name: "Other", color: "#475569" })).toMatchObject({ ok: true });
    expect(await updateSharedCategory(db, admin, food, { name: "Healthcare", color: "#0f766e" })).toMatchObject({ ok: false });
    expect(await updateSharedCategory(db, admin, food, { name: "food", color: "#0f766e" })).toMatchObject({ ok: true });
  });

  it("deletes only when nothing uses the category, never Other, and it stays deleted", async () => {
    const list = await listSharedCategories(db);
    const id = (name: string) => list.find((c) => c.name === name)!.id;
    expect(list.at(-1)).toMatchObject({ name: "Other", protected: true });

    await db.expense.create({ data: { userId: consumer, title: "Bus", amountMinor: 100, categoryId: id("Transportation"), date: new Date(), paymentMethod: "CASH" } });
    expect(await deleteSharedCategory(db, admin, id("Transportation"))).toMatchObject({ ok: false, error: expect.stringContaining("used by 1 expense") });
    expect(await deleteSharedCategory(db, admin, id("Other"))).toMatchObject({ ok: false, error: expect.stringContaining("can’t be deleted") });

    expect(await deleteSharedCategory(db, admin, id("Education"))).toMatchObject({ ok: true });
    expect((await audit()).map((l) => [l.action, l.targetLabel])).toEqual([["CATEGORY_DELETED", "Education"]]);

    // Deleting a personal category (which moves expenses to Other) must not bring Education back.
    const pets = await createCategory(db, consumer, { name: "Pets", color: "#0f766e" });
    if (!pets.ok) throw new Error("setup");
    expect(await deleteCategory(db, consumer, pets.categoryId)).toMatchObject({ ok: true });
    expect(await db.category.count({ where: { isSystem: true, nameKey: "education" } })).toBe(0);
  });
});

describe("audit log", () => {
  it("lists newest first and filters by action", async () => {
    await banUser(db, admin, consumer, { reason: "" });
    await unbanUser(db, admin, consumer);
    await changeRole(db, admin, other, { role: "ADMIN" });
    const all = await listAuditLogs(db, parseAuditQuery({}));
    expect(all.rows.map((r) => r.action)).toEqual(["ROLE_CHANGED", "USER_UNBANNED", "USER_BANNED"]);
    const bans = await listAuditLogs(db, parseAuditQuery({ action: "USER_BANNED" }));
    expect(bans.total).toBe(1);
    expect(parseAuditQuery({ action: "DROP_TABLE" }).action).toBe("");
  });
});
