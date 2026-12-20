# EXPENSE TRACKER: Expense Monitoring and Budgeting

A web app for recording expenses, organising categories, setting budgets, getting budget alerts and analysing
spending, with an admin area for managing accounts and shared categories.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MongoDB (via Prisma 6), Auth.js,
React Hook Form + Zod, Recharts, Lucide icons and jsPDF. Everything runs locally; there are no paid services.

> **Status:** feature-complete for its scope and tested (see [Testing](#testing)). It has been run on a single
> Windows development machine only. It has **not** been deployed, load-tested or security-audited by a third
> party, so treat it as a well-tested project rather than a production-proven service. Read
> [Known limitations](#known-limitations) before running it for real users.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Setup](#setup)
- [Running it](#running-it)
- [Testing](#testing)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- Feature details: [authentication](#how-authentication-works), [dashboard](#how-the-dashboard-calculates-figures),
  [expenses](#expenses-categories-and-receipts), [budgets](#budgets), [notifications](#notifications),
  [reports](#reports-and-exports), [admin](#admin-area)
- [Known limitations](#known-limitations)

## Features

- **Accounts:** registration and sign-in with email and password; banned accounts can't sign in.
- **Roles:** guests (sign-in and registration only), consumers (their own data only) and administrators.
- **Dashboard:** this month's and this week's spending with comparisons, budget status, a six-month trend,
  spending by category and payment method, recent transactions and notifications.
- **Expenses:** add, edit, delete, search, filter, sort and page; optional receipt upload (JPG, PNG, WebP, PDF).
- **Categories:** 11 shared categories plus up to 50 personal ones per person.
- **Budgets:** daily, weekly or monthly; overall or per category; with history and the expenses counted.
- **Notifications:** in-app budget warnings (80%), exceeded alerts (above 100%), milestones and system notices.
- **Reports:** any date range, filtered by category and payment method, with CSV and PDF downloads.
- **Admin area:** overview, user search, ban and unban, role changes, shared categories and an audit log.

## Requirements

- **Node.js 22.12 or newer** (npm 10 or newer). Check with `node -v`.
- **MongoDB Community Server 7 or newer**, installed locally and running **as a replica set**. Prisma needs a
  replica set because it uses transactions. Step 2 below converts a normal installation; it is a one-time change.
- About 1 GB of free disk space for dependencies and the build. Receipts use additional space.

## Setup

Run these from the project folder. Windows commands are shown; macOS and Linux work the same except step 2.

1. **Install dependencies.** This also runs `prisma generate`, which creates the database client.
   ```bash
   npm install
   ```
   If you change `prisma/schema.prisma` later, run `npm run db:generate` again.

2. **Enable a MongoDB replica set (once).** From an *Administrator* PowerShell in this folder:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\enable-mongodb-replica-set.ps1
   ```
   The script backs up `mongod.cfg`, adds `replication: replSetName: rs0`, restarts the MongoDB service and
   initialises the replica set. Existing data is not touched. On macOS or Linux, add
   ```yaml
   replication:
     replSetName: rs0
   ```
   to `mongod.conf`, restart `mongod`, then run `npm run db:replica-init`.

3. **Configure the environment.** Copy `.env.example` to `.env`, then set `AUTH_SECRET` to a random value:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   The defaults for everything else work locally. See [Environment variables](#environment-variables).

4. **Initialise the database.** MongoDB has no migrations; this creates the indexes, including the unique ones
   that prevent duplicate emails and duplicate alerts. The 11 shared categories are created automatically the
   first time someone signs in.
   ```bash
   npm run db:push
   ```

5. **Create the first administrator.** There are no default administrator credentials anywhere in the code.
   You type the password at a hidden prompt; it is never passed as an argument or saved in shell history.
   ```bash
   npm run admin:create you@example.com "Your Name"
   # or promote an account you already registered:
   npm run admin:create you@example.com promote
   ```
   After this, the administrator can promote other accounts from the admin area.

6. **Start it:** `npm run dev`, then open http://localhost:3000.

## Running it

| Mode | Commands | When to use it |
| --- | --- | --- |
| Development | `npm run dev` | While changing code. Each page is compiled the first time you open it, so first visits take a few seconds. |
| Production | `npm run build`, then `npm start` | To use the app or judge its speed. Pages load in a fraction of a second. |

**If it feels slow:** development mode compiles each page on its first visit (2 to 5 seconds a page on a
dual-core laptop, longer for the first sign-in). That is how Next.js development mode works. Use the production
commands for real use. Other heavy programs running at the same time (for example Android or Gradle builds) also
slow it down noticeably.

Signing in deliberately takes about a third of a second, because passwords are hashed with bcrypt.

The admin area is at `/admin`; administrators also find it in their account menu.

## Testing

| Command | What it runs |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates route types, then runs the TypeScript compiler |
| `npm test` | Unit and component tests (Vitest, React Testing Library) |
| `npm run test:integration` | Database tests against a real MongoDB |
| `npm run test:e2e` | Browser tests (Playwright) at desktop, tablet and mobile sizes |

**Integration tests** need a separate database whose name ends in `_test`. The tests wipe it:
```powershell
$env:TEST_DATABASE_URL="mongodb://127.0.0.1:27017/expense-tracker_test?replicaSet=rs0&directConnection=true"
npm run test:integration
```

**End-to-end tests** run against a production build. Run these once, then the tests:
```bash
npx playwright install chromium
npm run build
npm run test:e2e
```
They use `E2E_DATABASE_URL` (default `expense-tracker_e2e_test`), which is wiped on each run, and start their own
server on port 3100.

On Windows, run Vitest from PowerShell, or from a shell whose current drive letter is upper-case (`E:` rather
than `e:`). A lower-case drive letter loads Vitest twice and fails with "failed to find the runner".

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MongoDB connection string. Must include the replica set, e.g. `?replicaSet=rs0&directConnection=true` |
| `AUTH_SECRET` | Yes | Encrypts session cookies. Random, at least 32 bytes. Never commit it. |
| `AUTH_TRUST_HOST` | Locally | `true` for local use or a server you control. Behind another proxy, set `AUTH_URL` instead. |
| `APP_TIMEZONE` | No | IANA time zone that decides what "today" is (default `UTC`; `.env.example` uses `Asia/Karachi`). |
| `BCRYPT_COST` | No | Password hashing work factor, 10 to 14 (default 11). |
| `RECEIPT_STORAGE_DIR` | No | Folder for uploaded receipts (default `./storage/receipts`). |
| `ENABLE_DESIGN_SYSTEM` | No | `true` shows the internal component page `/design-system` in a production build. Off by default; always available in development. |
| `TEST_DATABASE_URL` | Tests | Database for integration tests (name must end in `_test`). |
| `E2E_DATABASE_URL` | Tests | Database for end-to-end tests (default `expense-tracker_e2e_test`). |

`.env` is git-ignored. Only `.env.example`, which contains no secrets, is meant to be committed.

## Project structure

```
prisma/schema.prisma   Data model: users, categories, expenses, budgets, notifications, audit log
scripts/               First-admin script and MongoDB replica-set helpers
src/app/               Pages and route handlers (App Router)
  (site)/              Public website
  (auth)/              Sign-in and registration
  (app)/               Signed-in pages
  admin/               Admin area
  api/                 Receipts, report exports and Auth.js
src/actions/           Server actions: validate input, check the session, call src/server
src/server/            Database logic; every query is scoped to the signed-in user
src/components/        UI components
src/lib/               Shared helpers, Zod validation schemas and formatting
tests/                 unit/, integration/ and e2e/
```

## How authentication works

- **Passwords** are hashed with bcrypt (cost 11 by default, configurable with `BCRYPT_COST`). They are never
  stored, logged or returned.
- **Sessions** are encrypted, HTTP-only JWT cookies issued by Auth.js and valid for 7 days.
- **Every protected page and action re-reads the user from the database** (`src/server/auth/session.ts`). Banned
  users and revoked sessions are rejected on their next request. The proxy (`src/proxy.ts`) only redirects
  signed-out visitors early.
- **Roles are never taken from the client.** Registration always creates a `CONSUMER`. The first administrator
  is created with the command-line script; after that, administrators can promote other accounts in the admin
  area. The role is read from the database on every request, so a change applies on the person's next page load.
- **Brute-force protection:** an account locks for 15 minutes after 5 failed sign-ins (stored in the database).
  There are also per-device limits on sign-in and registration attempts.
- **Redirects** after sign-in only go to pages on this site.

## How the dashboard calculates figures

- Amounts are stored as whole minor units (paisa/cents), so totals never suffer floating-point rounding.
- Expense dates are calendar dates. "Today" is decided in `APP_TIMEZONE` (default `UTC`; set `Asia/Karachi`
  in `.env` for Pakistan time).
- Periods are half-open ranges: a day, an ISO week (Monday to Sunday) or a calendar month. Each expense
  falls in exactly one period, so nothing is double-counted.
- Comparisons use the same span of the previous period (e.g. 1–13 December vs 1–13 November).
- Budgets warn from 80% up to and including 100%, and are "exceeded" only above 100%.
- Every query is filtered by the signed-in user's id, taken from the server session.

## Expenses, categories and receipts

- **Expenses** (`/expenses`): add, edit and delete; search titles and notes; filter by category, payment
  method, date range and amount range; sort by date, amount or title; 10, 20 or 50 per page. The search and
  filters are kept in the URL, so a filtered view can be bookmarked or reloaded.
- **Categories** (`/categories`): the 11 shared categories can be used by everyone but changed only by
  administrators. Each user can create up to 50 categories of their own. Names are unique per user,
  case-insensitively, and can't reuse a shared name. Deleting a category moves its expenses to the shared
  "Other" category in one transaction. Deletion is refused while a budget uses the category.
- **Receipts:** an optional JPG, PNG, WebP or PDF up to 5 MB per expense.
  - Files are stored on this computer in `storage/receipts/<userId>/` under random names. Set
    `RECEIPT_STORAGE_DIR` to use a different folder.
  - The file type is checked from the file's contents, not its name or the browser's claim.
  - Stored paths are re-validated before every read or delete, so they can't point outside the folder.
  - Receipts are served only through `/api/receipts/<expenseId>`, and only to the expense's owner. Anyone else
    gets "not found".
  - Replacing or removing a receipt, or deleting its expense, deletes the old file.
- `storage/` is in `.gitignore`. Back it up along with the database if the receipts matter to you.

## Budgets

- **Budgets** (`/budgets`): create, edit, pause/resume and delete. Each budget has a name, a limit, a period
  (daily, weekly or monthly) and a scope (all spending, or one category). It starts on a date and either keeps
  repeating or ends on a chosen last day, which is included.
- **Periods follow the calendar:** single days, Monday-to-Sunday weeks and calendar months. A budget that starts or
  ends mid-period has a shorter first or last period, with the full limit.
- **Figures:** each running budget shows what has been spent, what remains (or how much it is over), the
  percentage used and a status:
  - **On track** below 80%;
  - **Nearly used** from 80% up to and including 100%;
  - **Exceeded** above 100%.
- **Detail page** (`/budgets/<id>`): the current period, the last six periods, and exactly which expenses were
  counted.
- **No double counting:**
  - Periods are half-open date ranges, so each expense falls in exactly one period.
  - Two budgets with the same scope, category and period can't cover the same day. The overlap is refused with
    a message naming the existing budget.
  - Category budgets are a subset of overall spending, so they're shown separately and never added to overall
    budgets.
- **Lifecycle:**
  - Paused budgets keep their settings but aren't tracked.
  - Scheduled budgets start in the future.
  - Ended budgets show their last periods.
- **Deleting:** removes the budget and its alerts. Expenses are never touched.

## Notifications

Notifications are shown inside EXPENSE TRACKER only: in the notification centre (`/notifications`), on the dashboard,
and as an unread count on the bell in the header. **Email and push notifications are not set up.**

- **Kinds of notification:**
  - `BUDGET_WARNING`: a running budget reaches 80% of its limit in the current period (up to and including 100%).
  - `BUDGET_EXCEEDED`: spending goes above 100%.
  - `MILESTONE`: your first expense, then 10, 50, 100, 250, 500 and 1,000 expenses; and a budget period that
    finished within its limit.
  - `SYSTEM`: notices from EXPENSE TRACKER, such as the welcome message for new accounts.
- **No duplicates:** each alert has a key made of budget, period start and threshold, protected by a unique
  database index. The same alert can't be created twice, even by simultaneous requests.
- **Kept up to date:** alerts are re-checked after every expense or budget change. If an edit or delete brings
  spending back under a threshold, that period's alert is withdrawn. If the limit or name changes, the alert's
  wording is updated. Read and unread state is kept. Paused budgets don't alert.
- **Catching up:** while you browse, EXPENSE TRACKER re-checks at most once a minute per user, to catch time-based
  events such as a budget period that just finished. Changes you make re-check immediately.
- **Notification centre:** All / Unread tabs, grouped by day, with "Mark as read" or "Mark as unread" on each
  notification and "Mark all as read". Budget alerts link to their budget, and opening one marks it read.

## Reports and exports

The reports page (`/reports`) analyses your own expenses over a chosen period. The filters live in the URL, so a
report can be bookmarked and the downloads always match what is on screen.

- **Filters:** date range (this month, last month, last 3, 6 or 12 months, this year, or a custom range of up to
  five years), category and payment method. Dates are inclusive. A category you can't use (for example someone
  else's private category) is ignored rather than revealing anything about it.
- **Figures:** total spent, number of transactions, average per expense, average per day (the total spread over
  every day in the range, including days with no spending), the highest and lowest single expense, spending by
  category and by payment method, and a monthly trend that shows every calendar month in the range, with a table
  view. The page lists the newest 100 transactions and links to the same selection on the Expenses page.
- **CSV** (`/api/reports/export?format=csv&...`): a short header block (title, period, filters, who it was
  prepared for, generation time, currency, total, count, average), then one row per expense with the amount as a
  plain decimal in a column named after the currency, and a total row. The file is UTF-8 with a byte-order mark so
  Excel shows non-English text correctly. Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a
  spreadsheet never runs them as formulas.
- **PDF:** an A4 report with the same header, summary figures, tables by category, payment method and month, every
  transaction with a total, and page numbers.
- **Privacy:** exports are generated for the signed-in user only (the owner comes from the session, never from the
  URL). Signed-out requests get 401. Responses are marked `Cache-Control: private, no-store`. Each user can export up
  to 20 files a minute, and one export can contain up to 10,000 expenses; a larger selection asks for a shorter range.

## Admin area

Only active administrators can open `/admin`; everyone else is sent to their own dashboard. The check reads the
database on every request, and every admin action checks again on the server, so someone who has just been
demoted or banned can't act with an old session.

- **Overview:** total, active and banned accounts, administrators, total transactions, shared and personal
  categories, recent registrations and recent administrator activity. Figures are counts only: administrators
  never see anyone's expenses, amounts, receipts or budgets.
- **Users:** search by name or email, filter by role and status, sort, and open an account's details (profile,
  last sign-in, counts of what it has recorded, and its history).
- **Ban and unban:** banning asks for confirmation and an optional reason (kept in the audit log, not shown to
  the person). It signs the account out everywhere and blocks sign-in. Unbanning also clears any sign-in lockout.
- **Roles:** make an account an administrator or a consumer, after confirmation. The person gets a notice inside
  EXPENSE TRACKER.
- **Safeguards:**
  - You can't ban yourself or change your own role.
  - The last active administrator can't be banned or demoted. This holds even when two administrators act at
    the same moment: such changes are serialised in a database transaction, and the second one is refused.
- **Shared categories:** create, rename and recolour them for everyone. A shared category can be deleted only
  when no expense or budget in any account uses it, so deleting never changes anyone's records. "Other" can't be
  renamed or deleted, because expenses from deleted personal categories move into it.
- **Audit log** (`/admin/audit`): every ban, unban, role change and shared-category change, with the
  administrator, the action, the target, the time and the details (reason, old and new role, old and new name or
  colour). It can be filtered by action, and entries can't be edited or deleted from the app. Creating the first
  administrator with the command-line script is logged too.

## Known limitations

These are honest limits of the current version:

- **Hosting:** it has only been run locally, and nothing here guarantees free hosting. Receipts are stored on the
  server's own disk, so a host must provide persistent storage. Storage is limited by free disk space; there is no
  per-user quota.
- **Single server:** the per-device rate limits and the once-a-minute notification check are kept in memory.
  They reset when the server restarts and aren't shared between several server processes. The account lockout
  after failed sign-ins is stored in the database and persists.
- **Rate limiting** identifies devices by the `X-Forwarded-For` header. Only rely on it behind a proxy you
  control, which sets that header itself.
- **No email:** there is no email verification, no password reset by email, and no email or push notifications.
  Notifications appear inside the app only.
- **Budget alerts** are created for the current period of each running budget. Editing expenses in an earlier
  period doesn't create alerts for that past period. Time-based alerts (such as a period that just ended) appear
  within a minute of the next page view, not at the exact moment.
- **PDF exports** use the PDF standard fonts, which only cover Western European (Latin-1) characters. Text in
  other scripts, such as an Urdu expense title, appears as "?" in the PDF. The CSV export keeps every character.
- **Reports** are built on request, so very large ranges with many thousands of expenses take longer. One export
  is limited to 10,000 expenses.
- If the server stops between saving a receipt file and saving the database record, the file can be left behind
  without a record. It is never served, because receipts are only served through their expense.
- **Shared and personal names:** if an administrator creates a shared category with the same name as someone's
  personal category, that person sees both. The admin page shows how many people this affects.
- **Audit log:** entries can't be changed from the app, but anyone with direct database access could change them.
- **Development mode is slow** on first visits; see [Running it](#running-it).
