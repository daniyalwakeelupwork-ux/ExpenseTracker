import "server-only";
import type { Budget, BudgetPeriod, BudgetScope, Prisma, PrismaClient } from "@prisma/client";
import {
  budgetLifecycle,
  budgetPercent,
  budgetState,
  currentBudgetPeriod,
  PERIOD_LABELS,
  recentBudgetPeriods,
  spansOverlap,
  type BudgetLifecycle,
  type BudgetState,
} from "@/lib/budget";
import { parseDateOnly } from "@/lib/dates";
import { parseAmountToMinor } from "@/lib/money";
import { budgetFormSchema } from "@/lib/validation/budget";
import { findUsableCategory } from "./categories";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
export const MAX_BUDGETS_PER_USER = 100;

export type BudgetProgress = {
  id: string;
  name: string;
  scope: "OVERALL" | "CATEGORY";
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  categoryId: string | null;
  categoryName: string | null;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  percent: number;
  state: BudgetState;
  periodStart: Date;
  periodEnd: Date;
};

type BudgetWithCategory = Budget & { category: { name: string; color?: string } | null };

/** The expenses a budget counts: the user's own, in the range, and in its category if it has one. */
function countedWhere(userId: string, budget: Pick<Budget, "scope" | "categoryId">, range: { start: Date; end: Date }) {
  return {
    userId,
    date: { gte: range.start, lt: range.end },
    ...(budget.scope === "CATEGORY" && budget.categoryId ? { categoryId: budget.categoryId } : {}),
  } satisfies Prisma.ExpenseWhereInput;
}

async function spentIn(db: PrismaClient, userId: string, budget: Budget, range: { start: Date; end: Date }) {
  const agg = await db.expense.aggregate({ where: countedWhere(userId, budget, range), _sum: { amountMinor: true } });
  return agg._sum.amountMinor ?? 0;
}

function progressFor(budget: BudgetWithCategory, spent: number, range: { start: Date; end: Date }): BudgetProgress {
  return {
    id: budget.id,
    name: budget.name,
    scope: budget.scope,
    period: budget.period,
    categoryId: budget.categoryId,
    categoryName: budget.category?.name ?? null,
    limitMinor: budget.amountMinor,
    spentMinor: spent,
    remainingMinor: budget.amountMinor - spent,
    percent: budgetPercent(spent, budget.amountMinor),
    state: budgetState(spent, budget.amountMinor),
    periodStart: range.start,
    periodEnd: range.end,
  };
}

/** Spending against one budget in its current period. Category budgets count only that category. */
export async function budgetProgress(
  db: PrismaClient,
  userId: string,
  budget: BudgetWithCategory,
  today: Date,
): Promise<BudgetProgress | null> {
  const range = currentBudgetPeriod(budget.period, today, budget.startDate, budget.endDate);
  if (!range) return null;
  return progressFor(budget, await spentIn(db, userId, budget, range), range);
}

/** All of the user's budgets that are running today, with their progress. */
export async function activeBudgetProgress(db: PrismaClient, userId: string, today: Date) {
  const budgets = await db.budget.findMany({
    where: {
      userId,
      isActive: true,
      startDate: { lte: today },
      // In MongoDB an unset optional field is *missing*, which `null` alone doesn't match.
      OR: [{ endDate: { isSet: false } }, { endDate: null }, { endDate: { gte: today } }],
    },
    include: { category: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const results = await Promise.all(budgets.map((b) => budgetProgress(db, userId, b, today)));
  return results.filter((r): r is BudgetProgress => r !== null);
}

/* ------------------------------------------------------------------ */
/* Create, update, pause, delete                                       */
/* ------------------------------------------------------------------ */

export type BudgetMutationResult =
  | { ok: true; budgetId: string }
  | { ok: false; notFound?: boolean; error?: string; fieldErrors: Record<string, string> };

type ValidBudget = {
  name: string;
  amountMinor: number;
  scope: BudgetScope;
  categoryId: string | null;
  period: BudgetPeriod;
  startDate: Date;
  endDate: Date | null;
};

const FORM_FIELDS = ["name", "amount", "scope", "categoryId", "period", "startDate", "ends", "endDate"] as const;

function pickFormFields(input: unknown) {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of FORM_FIELDS) out[key] = typeof source[key] === "string" ? (source[key] as string) : "";
  return out;
}

async function validateBudget(
  db: PrismaClient,
  userId: string,
  input: unknown,
  exceptId?: string,
): Promise<{ ok: true; data: ValidBudget } | { ok: false; error?: string; fieldErrors: Record<string, string> }> {
  const parsed = budgetFormSchema.safeParse(pickFormFields(input));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, fieldErrors };
  }
  const v = parsed.data;
  const data: ValidBudget = {
    name: v.name,
    amountMinor: parseAmountToMinor(v.amount)!,
    scope: v.scope,
    categoryId: v.scope === "CATEGORY" ? v.categoryId : null,
    period: v.period,
    startDate: parseDateOnly(v.startDate)!,
    endDate: v.ends === "on_date" ? parseDateOnly(v.endDate)! : null,
  };

  if (data.categoryId && !(await findUsableCategory(db, userId, data.categoryId))) {
    return { ok: false, fieldErrors: { categoryId: "Choose one of your categories" } };
  }

  const conflict = await findOverlappingBudget(db, userId, data, exceptId);
  if (conflict) {
    const adj = PERIOD_LABELS[data.period].adjective.toLowerCase();
    const what = data.scope === "CATEGORY" ? `a ${adj} budget for this category` : `an overall ${adj} budget`;
    return {
      ok: false,
      error: `You already have ${what} (“${conflict.name}”) covering some of these dates. Edit that budget, or choose dates that don’t overlap, so no spending is counted twice.`,
      fieldErrors: {},
    };
  }
  return { ok: true, data };
}

/**
 * Two budgets with the same scope, category and period that cover the same
 * day would count the same spending twice, so they aren't allowed.
 */
async function findOverlappingBudget(db: PrismaClient, userId: string, data: ValidBudget, exceptId?: string) {
  const candidates = await db.budget.findMany({
    where: {
      userId,
      scope: data.scope,
      period: data.period,
      ...(data.categoryId ? { categoryId: data.categoryId } : {}),
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true, name: true, startDate: true, endDate: true, categoryId: true },
  });
  return (
    candidates.find(
      (b) => (data.categoryId ? true : !b.categoryId) && spansOverlap(b.startDate, b.endDate, data.startDate, data.endDate),
    ) ?? null
  );
}

export async function createBudget(db: PrismaClient, userId: string, input: unknown): Promise<BudgetMutationResult> {
  if ((await db.budget.count({ where: { userId } })) >= MAX_BUDGETS_PER_USER) {
    return { ok: false, error: `You can have up to ${MAX_BUDGETS_PER_USER} budgets.`, fieldErrors: {} };
  }
  const valid = await validateBudget(db, userId, input);
  if (!valid.ok) return valid;
  const created = await db.budget.create({ data: { userId, ...valid.data, isActive: true }, select: { id: true } });
  return { ok: true, budgetId: created.id };
}

export async function updateBudget(
  db: PrismaClient,
  userId: string,
  budgetId: string,
  input: unknown,
): Promise<BudgetMutationResult> {
  if (!OBJECT_ID.test(budgetId)) return { ok: false, notFound: true, fieldErrors: {} };
  const existing = await db.budget.findFirst({ where: { id: budgetId, userId }, select: { id: true } });
  if (!existing) return { ok: false, notFound: true, fieldErrors: {} };
  const valid = await validateBudget(db, userId, input, budgetId);
  if (!valid.ok) return valid;
  const { count } = await db.budget.updateMany({ where: { id: budgetId, userId }, data: valid.data });
  if (count === 0) return { ok: false, notFound: true, fieldErrors: {} };
  return { ok: true, budgetId };
}

/** Pause or resume a budget. A paused budget keeps its history but isn't tracked or alerted on. */
export async function setBudgetActive(db: PrismaClient, userId: string, budgetId: string, isActive: boolean) {
  if (!OBJECT_ID.test(budgetId)) return { ok: false as const };
  const { count } = await db.budget.updateMany({ where: { id: budgetId, userId }, data: { isActive } });
  return count === 1 ? { ok: true as const } : { ok: false as const };
}

export async function deleteBudget(db: PrismaClient, userId: string, budgetId: string) {
  if (!OBJECT_ID.test(budgetId)) return { ok: false as const };
  const existing = await db.budget.findFirst({ where: { id: budgetId, userId }, select: { name: true } });
  if (!existing) return { ok: false as const };
  // Alerts about a deleted budget no longer make sense to keep.
  await db.notification.deleteMany({ where: { userId, budgetId } });
  const { count } = await db.budget.deleteMany({ where: { id: budgetId, userId } });
  return count === 1 ? { ok: true as const, name: existing.name } : { ok: false as const };
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

export type BudgetSummary = {
  id: string;
  name: string;
  scope: "OVERALL" | "CATEGORY";
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  category: { id: string; name: string; color: string } | null;
  limitMinor: number;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  lifecycle: BudgetLifecycle;
  /** Present while the budget is running. */
  progress: {
    spentMinor: number;
    remainingMinor: number;
    percent: number;
    state: BudgetState;
    periodStart: string;
    /** Inclusive last day of the current period. */
    periodLast: string;
    daysLeft: number;
  } | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY = 86_400_000;

async function summarise(db: PrismaClient, userId: string, budget: BudgetWithCategory & { category: { id: string; name: string; color: string } | null }, today: Date): Promise<BudgetSummary> {
  const lifecycle = budgetLifecycle(budget, today);
  let progress: BudgetSummary["progress"] = null;
  if (lifecycle === "running") {
    const p = await budgetProgress(db, userId, budget, today);
    if (p) {
      progress = {
        spentMinor: p.spentMinor,
        remainingMinor: p.remainingMinor,
        percent: p.percent,
        state: p.state,
        periodStart: iso(p.periodStart),
        periodLast: iso(new Date(p.periodEnd.getTime() - DAY)),
        daysLeft: Math.round((p.periodEnd.getTime() - today.getTime()) / DAY),
      };
    }
  }
  return {
    id: budget.id,
    name: budget.name,
    scope: budget.scope,
    period: budget.period,
    category: budget.category,
    limitMinor: budget.amountMinor,
    startDate: iso(budget.startDate),
    endDate: budget.endDate ? iso(budget.endDate) : null,
    isActive: budget.isActive,
    lifecycle,
    progress,
  };
}

const periodOrder = { DAILY: 0, WEEKLY: 1, MONTHLY: 2 } as const;

/** Every budget the user has, with live progress for the running ones. */
export async function listBudgets(db: PrismaClient, userId: string, today: Date): Promise<BudgetSummary[]> {
  const budgets = await db.budget.findMany({
    where: { userId },
    include: { category: { select: { id: true, name: true, color: true } } },
  });
  const summaries = await Promise.all(budgets.map((b) => summarise(db, userId, b, today)));
  return summaries.sort(
    (a, b) =>
      Number(b.scope === "OVERALL") - Number(a.scope === "OVERALL") ||
      periodOrder[b.period] - periodOrder[a.period] ||
      a.name.localeCompare(b.name),
  );
}

export type BudgetDetail = BudgetSummary & {
  history: { start: string; last: string; spentMinor: number; percent: number; state: BudgetState; current: boolean }[];
  counted: { id: string; title: string; amountMinor: number; date: string; categoryName: string; categoryColor: string }[];
  countedTotal: number;
  countedRange: { start: string; last: string } | null;
};

/** One budget with its recent periods and the expenses counted in its latest period. */
export async function getBudgetDetail(db: PrismaClient, userId: string, budgetId: string, today: Date): Promise<BudgetDetail | null> {
  if (!OBJECT_ID.test(budgetId)) return null;
  const budget = await db.budget.findFirst({
    where: { id: budgetId, userId },
    include: { category: { select: { id: true, name: true, color: true } } },
  });
  if (!budget) return null;

  const summary = await summarise(db, userId, budget, today);
  const periods = recentBudgetPeriods(budget.period, today, budget.startDate, budget.endDate, 6);
  const spent = await Promise.all(periods.map((r) => spentIn(db, userId, budget, r)));
  const history = periods.map((r, i) => ({
    start: iso(r.start),
    last: iso(new Date(r.end.getTime() - DAY)),
    spentMinor: spent[i]!,
    percent: budgetPercent(spent[i]!, budget.amountMinor),
    state: budgetState(spent[i]!, budget.amountMinor),
    current: r.start <= today && today < r.end,
  }));

  const latest = periods[0];
  const counted = latest
    ? await db.expense.findMany({
        where: countedWhere(userId, budget, latest),
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 50,
        select: { id: true, title: true, amountMinor: true, date: true, category: { select: { name: true, color: true } } },
      })
    : [];

  return {
    ...summary,
    history,
    counted: counted.map((e) => ({
      id: e.id,
      title: e.title,
      amountMinor: e.amountMinor,
      date: iso(e.date),
      categoryName: e.category.name,
      categoryColor: e.category.color,
    })),
    countedTotal: spent[0] ?? 0,
    countedRange: latest ? { start: iso(latest.start), last: iso(new Date(latest.end.getTime() - DAY)) } : null,
  };
}
