import Link from "next/link";
import { ArrowLeft, ChartPie, PiggyBank, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/lib/site";

const principles = [
  {
    icon: ShieldCheck,
    title: "Private by default",
    text: "Your records are visible only to you. Every request is checked on the server.",
  },
  {
    icon: PiggyBank,
    title: "Budgets that speak up early",
    text: "Daily, weekly and monthly limits with a warning before you reach them.",
  },
  {
    icon: ChartPie,
    title: "Reports you can take with you",
    text: "Filter by date, category or payment method and export to PDF or CSV.",
  },
];

/** Decorative ledger ruling for the brand panel. Purely ornamental, no data. */
function LedgerRuling() {
  return (
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
      <defs>
        <pattern id="ruling" width="56" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 27.5H56" stroke="rgb(215 230 221 / 0.07)" strokeWidth="1" />
        </pattern>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset="0.35" stopColor="white" stopOpacity="1" />
          <stop offset="1" stopColor="white" stopOpacity="0.2" />
        </linearGradient>
        <mask id="fade-mask">
          <rect width="100%" height="100%" fill="url(#fade)" />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#ruling)" mask="url(#fade-mask)" />
      <line x1="36" y1="0" x2="36" y2="100%" stroke="rgb(35 135 106 / 0.35)" strokeWidth="1" />
      <line x1="40" y1="0" x2="40" y2="100%" stroke="rgb(35 135 106 / 0.18)" strokeWidth="1" />
    </svg>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden w-[44%] max-w-[620px] shrink-0 flex-col overflow-hidden bg-pine-900 text-pine-100 lg:flex">
        <LedgerRuling />
        <div className="relative flex flex-1 flex-col px-14 py-12 xl:px-20">
          <Link href="/" className="self-start rounded-lg" aria-label="EXPENSE TRACKER home">
            <Logo inverted />
          </Link>

          <div className="my-auto max-w-md py-16">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-pine-300">
              {siteConfig.tagline}
            </p>
            <h2 className="mt-5 font-display text-[44px] font-normal leading-[1.05] tracking-[-0.025em] text-paper xl:text-[52px]">
              Every expense,
              <br />
              <em className="font-light text-pine-200">accounted for.</em>
            </h2>
            <p className="mt-6 text-[15px] leading-relaxed text-pine-200/90">
              Record what you spend, set limits that suit how you live, and see clearly where your money goes each
              month.
            </p>

            <ul className="mt-12 flex flex-col gap-6 border-t border-pine-700/70 pt-10">
              {principles.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-4">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-pine-800 ring-1 ring-pine-700">
                    <Icon className="size-[18px] text-pine-200" aria-hidden="true" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-paper">{title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-pine-300">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-pine-400">
            © {new Date().getFullYear()} {siteConfig.name}
          </p>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center justify-between px-5 sm:px-8 lg:justify-end">
          <Link href="/" className="rounded-lg lg:hidden" aria-label="EXPENSE TRACKER home">
            <Logo />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Back to website</span>
            <span className="sm:hidden">Home</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:py-16">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
