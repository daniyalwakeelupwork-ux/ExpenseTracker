import "server-only";
import { Prisma, type NotificationType, type PrismaClient } from "@prisma/client";
import { budgetState, currentBudgetPeriod, PERIOD_LABELS, recentBudgetPeriods, WARNING_THRESHOLD } from "@/lib/budget";
import { formatDateRange } from "@/lib/format";
import { formatMoney } from "@/lib/money";

/**
 * In-app notifications. Nothing here sends email or push messages: alerts
 * are only shown inside EXPENSE TRACKER.
 *
 * Duplicate prevention: every notification has a dedupeKey with a unique
 * index, e.g. "budget:<budgetId>:<periodStart>:80". Creating the same alert
 * twice, even from two requests at once, fails on the index and is ignored.
 */

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** In MongoDB an unset optional field is missing, which `null` alone doesn't match. */
export const UNREAD = { OR: [{ readAt: { isSet: false } }, { readAt: null }] } satisfies Prisma.NotificationWhereInput;

export const EXPENSE_MILESTONES = [1, 10, 50, 100, 250, 500, 1000] as const;

type NewNotification = {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  dedupeKey: string;
  budgetId?: string | null;
  periodStart?: Date | null;
  threshold?: number | null;
};

/** Create unless one with the same key exists. Returns true when a new notification was created. */
export async function createOnce(db: PrismaClient, n: NewNotification) {
  try {
    await db.notification.create({ data: n });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
    throw err;
  }
}

export const budgetAlertKey = (budgetId: string, periodStart: Date, threshold: number) =>
  `budget:${budgetId}:${iso(periodStart)}:${threshold}`;

type AlertBudget = {
  id: string;
  name: string;
  amountMinor: number;
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  category: { name: string } | null;
};

function alertText(budget: AlertBudget, threshold: 80 | 100, range: { start: Date; end: Date }, currency: string) {
  const span = formatDateRange(range.start, new Date(range.end.getTime() - DAY));
  const limit = formatMoney(budget.amountMinor, currency);
  const scope = budget.category ? ` on ${budget.category.name}` : "";
  const period = PERIOD_LABELS[budget.period].adjective.toLowerCase();
  return threshold === 80
    ? {
        title: `“${budget.name}” is nearly used`,
        message: `Spending${scope} has reached ${WARNING_THRESHOLD}% of the ${limit} ${period} limit for ${span}.`,
      }
    : {
        title: `“${budget.name}” is over budget`,
        message: `Spending${scope} has gone over the ${limit} ${period} limit for ${span}.`,
      };
}

type SyncBudget = Prisma.BudgetGetPayload<{ include: { category: { select: { name: true } } } }>;

/** Spending that counts towards a budget in one period. */
async function spentIn(db: PrismaClient, userId: string, budget: SyncBudget, range: { start: Date; end: Date }) {
  const agg = await db.expense.aggregate({
    where: {
      userId,
      date: { gte: range.start, lt: range.end },
      ...(budget.scope === "CATEGORY" && budget.categoryId ? { categoryId: budget.categoryId } : {}),
    },
    _sum: { amountMinor: true },
  });
  return agg._sum.amountMinor ?? 0;
}

/**
 * Bring budget alerts in line with current spending for every running budget.
 *
 * - From 80% up to and including 100%: one BUDGET_WARNING per budget and period.
 * - Above 100%: one BUDGET_EXCEEDED per budget and period.
 * - If an edit or delete brings spending back under a threshold, that
 *   period's alert is removed, so alerts never claim something that's no
 *   longer true. Crossing it again creates it again.
 * - If the limit or name changes, existing alerts are re-worded.
 *
 * Reads happen in one parallel batch and nothing is written unless something
 * changed, so a sync with nothing to do is cheap.
 */
async function syncBudgetAlerts(db: PrismaClient, userId: string, currency: string, today: Date, budgets: SyncBudget[]) {
  const running = budgets
    .filter((b) => b.startDate <= today && (!b.endDate || b.endDate >= today))
    .map((budget) => ({ budget, range: currentBudgetPeriod(budget.period, today, budget.startDate, budget.endDate) }))
    .filter((r): r is { budget: SyncBudget; range: { start: Date; end: Date } } => r.range !== null);
  if (running.length === 0) return 0;

  const earliest = new Date(Math.min(...running.map((r) => r.range.start.getTime())));
  const [spent, existingAll] = await Promise.all([
    Promise.all(running.map((r) => spentIn(db, userId, r.budget, r.range))),
    db.notification.findMany({
      where: {
        userId,
        budgetId: { in: running.map((r) => r.budget.id) },
        type: { in: ["BUDGET_WARNING", "BUDGET_EXCEEDED"] },
        periodStart: { gte: earliest },
      },
      select: { id: true, dedupeKey: true, title: true, message: true, budgetId: true, periodStart: true },
    }),
  ]);

  const stale: string[] = [];
  const writes: Promise<boolean>[] = [];
  running.forEach(({ budget, range }, i) => {
    const existing = existingAll.filter(
      (n) => n.budgetId === budget.id && n.periodStart && n.periodStart >= range.start && n.periodStart < range.end,
    );
    const byKey = new Map(existing.map((n) => [n.dedupeKey, n]));
    const warningKey = budgetAlertKey(budget.id, range.start, 80);
    const exceededKey = budgetAlertKey(budget.id, range.start, 100);

    const wanted = new Map<string, 80 | 100>();
    const state = budgetState(spent[i] ?? 0, budget.amountMinor);
    if (state === "exceeded") wanted.set(exceededKey, 100);
    // Keep the warning once it has been sent, even after the budget goes over.
    if (state === "warning" || (state === "exceeded" && byKey.has(warningKey))) wanted.set(warningKey, 80);

    for (const n of existing) if (!wanted.has(n.dedupeKey)) stale.push(n.id);

    for (const [key, threshold] of wanted) {
      const text = alertText(budget, threshold, range, currency);
      const current = byKey.get(key);
      if (current) {
        if (current.title !== text.title || current.message !== text.message) {
          writes.push(db.notification.update({ where: { id: current.id }, data: text }).then(() => false));
        }
        continue;
      }
      writes.push(
        createOnce(db, {
          userId,
          type: threshold === 80 ? "BUDGET_WARNING" : "BUDGET_EXCEEDED",
          ...text,
          dedupeKey: key,
          budgetId: budget.id,
          periodStart: range.start,
          threshold,
        }),
      );
    }
  });

  if (stale.length) writes.push(db.notification.deleteMany({ where: { id: { in: stale }, userId } }).then(() => false));
  return (await Promise.all(writes)).filter(Boolean).length;
}

/**
 * MILESTONE: a budget's most recent finished period ended within its limit.
 * Removed again if a later edit pushes that period over.
 */
async function syncWithinBudgetMilestones(db: PrismaClient, userId: string, currency: string, today: Date, budgets: SyncBudget[]) {
  const candidates = budgets
    .filter((b) => b.startDate < today)
    .map((budget) => {
      // The newest period that has fully finished before today.
      const finished = recentBudgetPeriods(budget.period, today, budget.startDate, budget.endDate, 2).find((p) => p.end <= today);
      return finished ? { budget, finished, key: `milestone:within:${budget.id}:${iso(finished.start)}` } : null;
    })
    .filter((c) => c !== null);
  if (candidates.length === 0) return 0;

  const [spent, existing] = await Promise.all([
    Promise.all(candidates.map((c) => spentIn(db, userId, c.budget, c.finished))),
    db.notification.findMany({ where: { userId, dedupeKey: { in: candidates.map((c) => c.key) } }, select: { dedupeKey: true } }),
  ]);
  const have = new Set(existing.map((n) => n.dedupeKey));

  const writes: Promise<boolean>[] = [];
  const withdraw: string[] = [];
  candidates.forEach(({ budget, finished, key }, i) => {
    const total = spent[i] ?? 0;
    const within = total > 0 && total <= budget.amountMinor;
    if (within && !have.has(key)) {
      const span = formatDateRange(finished.start, new Date(finished.end.getTime() - DAY));
      writes.push(
        createOnce(db, {
          userId,
          type: "MILESTONE",
          title: `You stayed within “${budget.name}”`,
          message: `You spent ${formatMoney(total, currency)} of ${formatMoney(budget.amountMinor, currency)} for ${span}.`,
          dedupeKey: key,
          budgetId: budget.id,
          periodStart: finished.start,
        }),
      );
    } else if (!within && have.has(key)) {
      withdraw.push(key);
    }
  });
  if (withdraw.length) writes.push(db.notification.deleteMany({ where: { userId, dedupeKey: { in: withdraw } } }).then(() => false));
  return (await Promise.all(writes)).filter(Boolean).length;
}

/** MILESTONE: the number of expenses recorded reached 1, 10, 50, … Only the highest reached is announced. */
async function syncExpenseCountMilestone(db: PrismaClient, userId: string) {
  const count = await db.expense.count({ where: { userId } });
  const reached = [...EXPENSE_MILESTONES].reverse().find((n) => count >= n);
  if (!reached) return 0;
  const dedupeKey = `milestone:expenses:${userId}:${reached}`;
  if (await db.notification.findUnique({ where: { dedupeKey }, select: { id: true } })) return 0;
  const made = await createOnce(db, {
    userId,
    type: "MILESTONE",
    title: reached === 1 ? "Your first expense is recorded" : `${reached.toLocaleString("en-US")} expenses recorded`,
    message:
      reached === 1
        ? "Keep adding expenses as you spend, and your dashboard and budgets stay up to date."
        : `You’ve recorded ${reached.toLocaleString("en-US")} expenses in EXPENSE TRACKER. Nice consistency.`,
    dedupeKey,
  });
  return made ? 1 : 0;
}

/**
 * Bring all automatic notifications up to date for one user. Safe to call
 * repeatedly and concurrently. Called after expenses or budgets change, and
 * (at most once a minute) while browsing, to catch periods that finished
 * since the last visit.
 */
export async function syncNotifications(db: PrismaClient, userId: string, today: Date) {
  const [user, budgets] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { currency: true } }),
    db.budget.findMany({
      where: { userId, isActive: true, startDate: { lte: today } },
      include: { category: { select: { name: true } } },
    }),
  ]);
  if (!user) return { created: 0 };
  const counts = await Promise.all([
    syncBudgetAlerts(db, userId, user.currency, today, budgets),
    syncWithinBudgetMilestones(db, userId, user.currency, today, budgets),
    syncExpenseCountMilestone(db, userId),
  ]);
  return { created: counts.reduce((a, b) => a + b, 0) };
}

/** SYSTEM notice, at most once per key per user. */
export async function notifySystem(db: PrismaClient, userId: string, key: string, title: string, message: string) {
  return createOnce(db, { userId, type: "SYSTEM", title, message, dedupeKey: `system:${userId}:${key}` });
}

export async function sendWelcome(db: PrismaClient, userId: string) {
  return notifySystem(
    db,
    userId,
    "welcome",
    "Welcome to EXPENSE TRACKER",
    "Add your first expense, then set a budget. Budget alerts and milestones appear here, inside EXPENSE TRACKER. Email and push notifications aren’t available.",
  );
}

/* ------------------------------------------------------------------ */
/* Reading and marking                                                 */
/* ------------------------------------------------------------------ */

export async function unreadCount(db: PrismaClient, userId: string) {
  return db.notification.count({ where: { userId, ...UNREAD } });
}

export const NOTIFICATIONS_PAGE_SIZE = 20;

export type NotificationItem = {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  href: string | null;
};

export async function listNotifications(
  db: PrismaClient,
  userId: string,
  options: { unreadOnly?: boolean; page?: number } = {},
) {
  const where: Prisma.NotificationWhereInput = { userId, ...(options.unreadOnly ? UNREAD : {}) };
  const [total, unread] = await Promise.all([db.notification.count({ where }), unreadCount(db, userId)]);
  const pageCount = Math.max(1, Math.ceil(total / NOTIFICATIONS_PAGE_SIZE));
  const page = Math.min(Math.max(1, options.page ?? 1), pageCount);
  const rows = await db.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * NOTIFICATIONS_PAGE_SIZE,
    take: NOTIFICATIONS_PAGE_SIZE,
    select: { id: true, type: true, title: true, message: true, createdAt: true, readAt: true, budgetId: true },
  });
  const items: NotificationItem[] = rows.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    createdAt: n.createdAt.toISOString(),
    read: Boolean(n.readAt),
    href: n.budgetId ? `/budgets/${n.budgetId}` : null,
  }));
  return { items, total, unread, page, pageCount };
}

/** Mark one of the user's notifications read (or unread). Another user's id changes nothing. */
export async function setNotificationRead(db: PrismaClient, userId: string, id: string, read: boolean) {
  if (!OBJECT_ID.test(id)) return false;
  const { count } = await db.notification.updateMany({ where: { id, userId }, data: { readAt: read ? new Date() : null } });
  return count === 1;
}

export async function markAllRead(db: PrismaClient, userId: string) {
  const { count } = await db.notification.updateMany({ where: { userId, ...UNREAD }, data: { readAt: new Date() } });
  return count;
}

/** Sync after a change without letting a notification problem fail the change itself. */
export async function syncNotificationsSafely(db: PrismaClient, userId: string, today: Date) {
  try {
    await syncNotifications(db, userId, today);
  } catch (err) {
    console.error("Notification sync failed", err);
  }
}

const recentSyncs = new Map<string, { at: number; done: Promise<void> }>();

/**
 * Sync while browsing, at most once a minute per user and server process.
 * Changes made through the app sync immediately anyway; this only catches
 * time-based events such as a budget period that just ended.
 *
 * The layout and the page (and the background prefetches of other pages)
 * all call this; within the minute they share the same sync, waiting for it
 * if it is still running, so a page never renders half-way through one.
 */
export function syncNotificationsIfStale(db: PrismaClient, userId: string, today: Date, now = Date.now()): Promise<void> {
  const last = recentSyncs.get(userId);
  if (last && now - last.at < 60_000) return last.done;
  const done = syncNotificationsSafely(db, userId, today);
  if (recentSyncs.size > 10_000) recentSyncs.clear();
  recentSyncs.set(userId, { at: now, done });
  return done;
}
