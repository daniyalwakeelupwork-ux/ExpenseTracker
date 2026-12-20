import type { AuditAction, Role, UserStatus } from "@prisma/client";
import { z } from "zod";

/**
 * Shared admin helpers: labels, URL state for the user list and audit log,
 * and validation for admin inputs. Safe to import on the client.
 */

export const ROLE_LABELS: Record<Role, string> = { CONSUMER: "Consumer", ADMIN: "Administrator" };
export const STATUS_LABELS: Record<UserStatus, string> = { ACTIVE: "Active", BANNED: "Banned" };

export const AUDIT_ACTIONS = [
  "USER_BANNED",
  "USER_UNBANNED",
  "ROLE_CHANGED",
  "CATEGORY_CREATED",
  "CATEGORY_UPDATED",
  "CATEGORY_DELETED",
  "ADMIN_BOOTSTRAPPED",
] as const satisfies readonly AuditAction[];

export const AUDIT_LABELS: Record<AuditAction, string> = {
  USER_BANNED: "Banned a user",
  USER_UNBANNED: "Unbanned a user",
  ROLE_CHANGED: "Changed a role",
  CATEGORY_CREATED: "Created a category",
  CATEGORY_UPDATED: "Edited a category",
  CATEGORY_DELETED: "Deleted a category",
  ADMIN_BOOTSTRAPPED: "Set up an administrator",
};

export const ADMIN_PAGE_SIZE = 20;
export const AUDIT_PAGE_SIZE = 25;

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function read(params: RawParams, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === "string" ? s.trim() : "";
}

function readPage(params: RawParams) {
  const n = Number(read(params, "page"));
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}

/* ------------------------------------------------------------------ */
/* User list                                                           */
/* ------------------------------------------------------------------ */

export const USER_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "last_login", label: "Recently signed in" },
] as const;
export type UserSort = (typeof USER_SORTS)[number]["value"];

export type UserQuery = {
  q: string;
  role: Role | "";
  status: UserStatus | "";
  sort: UserSort;
  page: number;
};

export const EMPTY_USER_QUERY: UserQuery = { q: "", role: "", status: "", sort: "newest", page: 1 };

export function parseUserQuery(params: RawParams): UserQuery {
  const role = read(params, "role");
  const status = read(params, "status");
  const sort = read(params, "sort");
  return {
    q: read(params, "q").slice(0, 100),
    role: role === "ADMIN" || role === "CONSUMER" ? role : "",
    status: status === "ACTIVE" || status === "BANNED" ? status : "",
    sort: USER_SORTS.some((s) => s.value === sort) ? (sort as UserSort) : "newest",
    page: readPage(params),
  };
}

export function serializeUserQuery(query: UserQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.role) params.set("role", query.role);
  if (query.status) params.set("status", query.status);
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

export type AuditQuery = { action: AuditAction | ""; page: number };

export function parseAuditQuery(params: RawParams): AuditQuery {
  const action = read(params, "action");
  return {
    action: (AUDIT_ACTIONS as readonly string[]).includes(action) ? (action as AuditAction) : "",
    page: readPage(params),
  };
}

export function serializeAuditQuery(query: AuditQuery): string {
  const params = new URLSearchParams();
  if (query.action) params.set("action", query.action);
  if (query.page > 1) params.set("page", String(query.page));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

export const BAN_REASON_MAX = 200;

export const banSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(BAN_REASON_MAX, `Keep the reason under ${BAN_REASON_MAX} characters`)
    .transform((s) => s.replace(/\s+/g, " ")),
});

export const roleSchema = z.object({ role: z.enum(["CONSUMER", "ADMIN"], "Choose a role") });

/** Readable lines for an audit entry's metadata, e.g. "Role: Consumer → Administrator". */
export function describeAuditMetadata(action: AuditAction, metadata: unknown): string[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const m = metadata as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
  const lines: string[] = [];
  switch (action) {
    case "USER_BANNED":
      lines.push(str(m.reason) ? `Reason: ${str(m.reason)}` : "No reason given");
      if (str(m.previousRole) === "ADMIN") lines.push("The account was an administrator");
      break;
    case "USER_UNBANNED":
      if (str(m.previousReason)) lines.push(`Ban reason was: ${str(m.previousReason)}`);
      break;
    case "ROLE_CHANGED":
    case "ADMIN_BOOTSTRAPPED": {
      const from = str(m.from);
      const to = str(m.to);
      if (from && to) lines.push(`Role: ${ROLE_LABELS[from as Role] ?? from} → ${ROLE_LABELS[to as Role] ?? to}`);
      if (str(m.via) === "cli") lines.push(str(m.change) === "created" ? "Account created from the command line" : "Promoted from the command line");
      break;
    }
    case "CATEGORY_CREATED":
    case "CATEGORY_DELETED":
      if (str(m.name)) lines.push(`Name: ${str(m.name)}`);
      if (str(m.color)) lines.push(`Colour: ${str(m.color)}`);
      break;
    case "CATEGORY_UPDATED": {
      const before = (m.before ?? {}) as Record<string, unknown>;
      const after = (m.after ?? {}) as Record<string, unknown>;
      if (str(before.name) !== str(after.name)) lines.push(`Name: ${str(before.name)} → ${str(after.name)}`);
      if (str(before.color) !== str(after.color)) lines.push(`Colour: ${str(before.color)} → ${str(after.color)}`);
      break;
    }
  }
  return lines;
}
