import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { formatMoney } from "@/lib/money";
import type { BudgetProgress } from "@/server/budgets";

/** Banner listing budgets at or past the warning threshold. */
export function BudgetWarnings({ warnings, currency }: { warnings: BudgetProgress[]; currency: string }) {
  if (warnings.length === 0) return null;
  const exceeded = warnings.filter((w) => w.state === "exceeded").length;
  const nearly = warnings.length - exceeded;
  const plural = (n: number, one: string, many: string) => `${n} budget${n === 1 ? "" : "s"} ${n === 1 ? one : many}`;
  const title = [
    exceeded > 0 ? plural(exceeded, "is over its limit", "are over their limits") : null,
    nearly > 0 ? plural(nearly, "is nearly used", "are nearly used") : null,
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <Alert tone={exceeded > 0 ? "error" : "warning"} title={title}
    >
      <ul className="mt-1 flex flex-col gap-0.5">
        {warnings.map((w) => (
          <li key={w.id}>
            <Link href="/budgets" className="font-medium underline-offset-4 hover:underline">
              {w.name}
            </Link>
            <span className="tabular">
              {" "}
              — {Math.round(w.percent)}% used
              {w.remainingMinor < 0
                ? `, ${formatMoney(-w.remainingMinor, currency)} over`
                : `, ${formatMoney(w.remainingMinor, currency)} left`}
            </span>
          </li>
        ))}
      </ul>
    </Alert>
  );
}
