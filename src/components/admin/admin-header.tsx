"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowLeft, ChevronDown, LogOut, Menu, X } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { Logo } from "@/components/layout/logo";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { cn, initials } from "@/lib/utils";

export const adminNav = [
  { label: "Overview", href: "/admin" },
  { label: "Users", href: "/admin/users" },
  { label: "Categories", href: "/admin/categories" },
  { label: "Audit log", href: "/admin/audit" },
];

const isActive = (pathname: string, href: string) =>
  href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);

/** Header for the admin area: a dark band so it is always clear you are acting as an administrator. */
export function AdminHeader({ user }: { user: { name: string; email: string } }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, startSignOut] = useTransition();
  const signOut = () => startSignOut(() => logoutAction());

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 bg-pine-900 text-paper">
      <a
        href="#main"
        className="sr-only z-[70] rounded-lg bg-paper px-4 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-6 px-5 sm:px-8">
        <Link href="/admin" className="flex shrink-0 items-center gap-3 rounded-lg" aria-label="EXPENSE TRACKER administration">
          <Logo inverted />
          <span className="rounded-md bg-paper/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-pine-100 ring-1 ring-inset ring-paper/15">
            Admin
          </span>
        </Link>

        <nav aria-label="Administration" className="hidden h-full flex-1 lg:block">
          <ul className="flex h-full items-center gap-1">
            {adminNav.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href} className="relative flex h-full items-center">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/60",
                      active ? "text-paper" : "text-pine-100/75 hover:bg-paper/10 hover:text-paper",
                    )}
                  >
                    {item.label}
                  </Link>
                  {active && <span aria-hidden="true" className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-pine-300" />}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <Link
            href="/dashboard"
            className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-pine-100/85 transition-colors hover:bg-paper/10 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/60 sm:inline-flex"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            My ledger
          </Link>
          <div className="hidden lg:block">
            <Dropdown
              label="Account"
              trigger={(props, { open }) => (
                <button
                  type="button"
                  {...props}
                  className="flex h-10 items-center gap-2 rounded-[10px] pl-1 pr-2 transition-colors hover:bg-paper/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/60"
                >
                  <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-paper/15 text-[12px] font-semibold text-paper ring-1 ring-paper/20">
                    {initials(user.name)}
                  </span>
                  <span className="sr-only">Account menu</span>
                  <ChevronDown aria-hidden="true" className={cn("size-4 text-pine-100/70 transition-transform", open && "rotate-180")} />
                </button>
              )}
            >
              <div className="px-2.5 pb-2 pt-1.5">
                <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                <p className="truncate text-[13px] text-muted">{user.email}</p>
              </div>
              <DropdownSeparator />
              <DropdownItem href="/dashboard" icon={<ArrowLeft aria-hidden="true" />}>
                Back to my ledger
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem icon={<LogOut aria-hidden="true" />} disabled={signingOut} onSelect={signOut}>
                {signingOut ? "Signing out…" : "Sign out"}
              </DropdownItem>
            </Dropdown>
          </div>
          <button
            type="button"
            className="-mr-2 flex size-10 items-center justify-center rounded-[10px] text-paper transition-colors hover:bg-paper/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paper/60 lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="admin-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div id="admin-menu" className={cn("border-t border-paper/10 lg:hidden", menuOpen ? "block" : "hidden")}>
        <nav aria-label="Admin menu" className="mx-auto flex max-w-[1180px] flex-col px-5 py-3 sm:px-8">
          {[...adminNav, { label: "Back to my ledger", href: "/dashboard" }].map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "rounded-lg px-2 py-3 text-[15px] font-medium",
                  active ? "bg-paper/10 text-paper" : "text-pine-100/85 hover:bg-paper/10",
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-paper/10 pb-2 pt-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-[13px] text-pine-100/70">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="rounded-lg px-3 py-2 text-sm font-medium ring-1 ring-paper/25 hover:bg-paper/10"
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
