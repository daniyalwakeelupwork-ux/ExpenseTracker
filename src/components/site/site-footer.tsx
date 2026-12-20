import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/lib/site";

const publicColumns = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
      { label: "How it works", href: "/#how-it-works" },
      { label: "Security", href: "/#security" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create account", href: "/register" },
    ],
  },
];

const memberColumns = [
  {
    title: "Your ledger",
    links: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Expenses", href: "/expenses" },
      { label: "Categories", href: "/categories" },
      { label: "Budgets", href: "/budgets" },
      { label: "Reports", href: "/reports" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Notifications", href: "/notifications" },
      { label: "Settings", href: "/settings" },
      { label: "About EXPENSE TRACKER", href: "/" },
    ],
  },
];

/** The same footer on every page; the link columns depend on whether someone is signed in. */
export function SiteFooter({ signedIn = false }: { signedIn?: boolean }) {
  const columns = signedIn ? memberColumns : publicColumns;
  return (
    <footer className="border-t border-line bg-paper-2/60">
      <div className="mx-auto grid w-full max-w-[1180px] gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{siteConfig.description}</p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">{col.title}</h2>
            <ul className="mt-4 flex flex-col gap-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  {/* The header already prefetches these pages; prefetching them again from the footer only adds server work. */}
                  <Link href={l.href} prefetch={false} className="text-sm text-ink-2 hover:text-pine-700">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1180px] px-5 py-5 text-xs text-faint sm:px-8">
          © {new Date().getFullYear()} {siteConfig.name}. {siteConfig.tagline}.
        </p>
      </div>
    </footer>
  );
}
