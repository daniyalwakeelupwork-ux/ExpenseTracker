import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { QuickAddButton } from "@/components/expenses/quick-add";
import { cn } from "@/lib/utils";

type Props = { hasExpenses: boolean; hasCustomCategories: boolean; hasBudgets: boolean };

/** Getting-started checklist. Each step's state comes from the user's real records. */
export function SetupSteps({ hasExpenses, hasCustomCategories, hasBudgets }: Props) {
  const steps = [
    {
      title: "Record an expense",
      text: "Add the amount, category, date and how you paid.",
      done: hasExpenses,
      action: <QuickAddButton size="sm" variant="secondary">Add expense</QuickAddButton>,
    },
    {
      title: "Organise categories",
      text: "Shared defaults are ready. Add your own if you need them.",
      done: hasCustomCategories,
      optional: true,
      action: <StepLink href="/categories">Review categories</StepLink>,
    },
    {
      title: "Set a budget",
      text: "Choose a daily, weekly or monthly limit and get warned at 80%.",
      done: hasBudgets,
      action: <StepLink href="/budgets">Create a budget</StepLink>,
    },
  ];
  const completed = steps.filter((s) => s.done && !s.optional).length;

  return (
    <section aria-labelledby="setup-heading" className="rounded-2xl border border-pine-200/70 bg-pine-50/70 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="setup-heading" className="font-display text-lg font-medium tracking-[-0.01em] text-pine-900">
          Set up your ledger
        </h2>
        <p className="text-[13px] text-pine-700">{completed} of 2 essential steps done</p>
      </div>
      <ol className="mt-5 grid gap-3 md:grid-cols-3">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className={cn(
              "flex gap-3.5 rounded-xl border bg-surface p-4 shadow-[var(--shadow-card)] md:flex-col md:gap-0",
              step.done ? "border-pine-100 opacity-80" : "border-pine-100",
            )}
          >
            <span
              className={cn(
                "tabular flex size-7 shrink-0 items-center justify-center rounded-full font-display text-[13px]",
                step.done ? "bg-positive text-white" : "bg-pine-800 text-white",
              )}
            >
              {step.done ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="mt-0.5 text-sm font-semibold text-ink md:mt-3">
                {step.title}
                {step.optional && <span className="ml-1.5 font-normal text-faint">Optional</span>}
                {step.done && <span className="sr-only"> (done)</span>}
              </p>
              <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted">{step.text}</p>
              {!step.done && <div className="mt-3">{step.action}</div>}
              {step.done && <p className="mt-3 text-[13px] font-medium text-positive">Done</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1.5 rounded text-[13px] font-medium text-pine-700 hover:text-pine-900">
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
