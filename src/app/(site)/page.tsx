import type { Metadata } from "next";
import {
  ArrowRight,
  Bell,
  ChartColumnBig,
  FileDown,
  KeyRound,
  Lock,
  PiggyBank,
  ReceiptText,
  ServerCog,
  ShieldCheck,
  Tags,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: { absolute: `${siteConfig.name}: expense monitoring and budgeting` },
};

const features = [
  {
    icon: ReceiptText,
    title: "Record expenses in seconds",
    text: "Amount, category, date, payment method and notes, with an optional receipt attached.",
  },
  {
    icon: Tags,
    title: "Categories that fit your life",
    text: "Start with sensible shared defaults, then add categories of your own.",
  },
  {
    icon: PiggyBank,
    title: "Budgets by day, week or month",
    text: "Set an overall limit or one per category and watch what remains update as you spend.",
  },
  {
    icon: Bell,
    title: "Warnings before it’s too late",
    text: "An alert at 80% of a budget and another if you go over, never repeated for the same period.",
  },
  {
    icon: ChartColumnBig,
    title: "Clear reports and trends",
    text: "See spending by category, by month and by payment method for any date range.",
  },
  {
    icon: FileDown,
    title: "Export when you need it",
    text: "Download any report as a formatted PDF or a CSV for your spreadsheet.",
  },
];

const steps = [
  {
    title: "Create your account",
    text: "Register with your email address. Your password is hashed before it is stored and is never kept in plain text.",
  },
  {
    title: "Record what you spend",
    text: "Add expenses as they happen, or catch up at the end of the day. Search, filter and edit them at any time.",
  },
  {
    title: "Set limits and review",
    text: "Create budgets, follow your progress on the dashboard and use reports to understand the month behind you.",
  },
];

const safeguards = [
  { icon: KeyRound, title: "Hashed passwords", text: "Passwords are hashed with bcrypt and never stored or shown." },
  { icon: ShieldCheck, title: "Checked on the server", text: "Every page and action verifies who you are and what you may access." },
  { icon: Lock, title: "Your records stay yours", text: "Expenses, budgets and receipts are only ever visible to their owner." },
  { icon: ServerCog, title: "Repeated-attempt protection", text: "Accounts lock briefly after several failed sign-in attempts." },
];

/** Decorative sketch of a ledger page. Placeholder bars only, with no figures. */
function LedgerSketch() {
  const rows = ["Food", "Transportation", "Utilities", "Shopping", "Healthcare"];
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[460px]">
      <div className="absolute -inset-4 -z-10 rounded-[28px] bg-pine-100/50" />
      <div className="absolute -right-3 top-10 -z-10 h-[88%] w-full rotate-[3deg] rounded-2xl border border-line bg-paper-2" />
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-raised)]">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-full bg-accent" />
            <span className="font-display text-lg tracking-[-0.01em] text-ink">This month</span>
          </div>
          <span className="h-2.5 w-16 rounded-full bg-paper-3" />
        </div>
        <ul className="divide-y divide-line/80">
          {rows.map((label, i) => (
            <li key={label} className="flex items-center gap-4 px-6 py-3.5">
              <span className="w-28 shrink-0 text-[13px] font-medium text-ink-2">{label}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-2">
                <span className="block h-full rounded-full bg-pine-300/70" style={{ width: `${82 - i * 14}%` }} />
              </span>
              <span className="h-2.5 w-12 shrink-0 rounded-full bg-paper-3" />
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-3 border-t border-line bg-paper/60 px-6 py-4">
          <span className="flex size-8 items-center justify-center rounded-lg bg-warning-soft text-warning">
            <Bell className="size-4" />
          </span>
          <div className="flex flex-1 flex-col gap-1.5">
            <span className="h-2.5 w-2/3 rounded-full bg-paper-3" />
            <span className="h-2 w-1/3 rounded-full bg-paper-2" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function HomePage() {
  const signedIn = Boolean(await getCurrentUser());

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid w-full max-w-[1180px] items-center gap-14 px-5 pb-20 pt-14 sm:px-8 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-28 lg:pt-24">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-accent">{siteConfig.tagline}</p>
            <h1 className="mt-5 font-display text-[40px] font-normal leading-[1.04] tracking-[-0.03em] text-ink sm:text-[54px] lg:text-[64px]">
              Know where your money goes, <em className="font-light text-pine-600">and where it should.</em>
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
              {siteConfig.name} keeps a careful record of your spending, sets limits that suit how you live, and tells
              you early when a budget is running out.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              {signedIn ? (
                <ButtonLink href="/dashboard" size="lg" trailingIcon={<ArrowRight className="size-4" aria-hidden="true" />}>
                  Go to your dashboard
                </ButtonLink>
              ) : (
                <>
                  <ButtonLink href="/register" size="lg" trailingIcon={<ArrowRight className="size-4" aria-hidden="true" />}>
                    Create a free account
                  </ButtonLink>
                  <ButtonLink href="/login" size="lg" variant="secondary">
                    Sign in
                  </ButtonLink>
                </>
              )}
            </div>
          </div>
          <LedgerSketch />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-faint">Features</p>
            <h2 className="mt-4 font-display text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-ink sm:text-[40px]">
              Everything a household ledger needs, nothing it doesn’t.
            </h2>
          </div>
          <ul className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="bg-surface p-7">
                <span className="flex size-10 items-center justify-center rounded-xl bg-pine-50 text-pine-700 ring-1 ring-pine-100">
                  <Icon className="size-5" aria-hidden="true" strokeWidth={1.75} />
                </span>
                <h3 className="mt-5 text-[15px] font-semibold text-ink">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-t border-line">
        <div className="mx-auto grid w-full max-w-[1180px] gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:py-28">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-faint">How it works</p>
            <h2 className="mt-4 font-display text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-ink sm:text-[40px]">
              Three steps from scattered receipts to a clear picture.
            </h2>
          </div>
          <ol className="flex flex-col">
            {steps.map((step, i) => (
              <li key={step.title} className="flex gap-6 border-t border-line py-7 first:border-t-0 first:pt-0 lg:first:pt-2">
                <span className="tabular font-display text-[40px] font-light leading-none text-pine-300">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-muted">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Security */}
      <section id="security" className="scroll-mt-20 bg-pine-900 text-pine-100">
        <div className="mx-auto w-full max-w-[1180px] px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-pine-300">Security and privacy</p>
            <h2 className="mt-4 font-display text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-paper sm:text-[40px]">
              Financial records deserve careful handling.
            </h2>
          </div>
          <ul className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {safeguards.map(({ icon: Icon, title, text }) => (
              <li key={title} className="border-t border-pine-700 pt-6">
                <Icon className="size-5 text-pine-300" aria-hidden="true" strokeWidth={1.75} />
                <h3 className="mt-4 text-[15px] font-semibold text-paper">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-pine-300">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Call to action */}
      <section className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1180px] flex-col items-start gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-[30px] font-normal leading-tight tracking-[-0.02em] text-ink sm:text-[36px]">
              Start your ledger today.
            </h2>
            <p className="mt-2 text-[15px] text-muted">Free to use. Your records stay private to you.</p>
          </div>
          <ButtonLink
            href={signedIn ? "/dashboard" : "/register"}
            size="lg"
            trailingIcon={<ArrowRight className="size-4" aria-hidden="true" />}
          >
            {signedIn ? "Open dashboard" : "Create an account"}
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
