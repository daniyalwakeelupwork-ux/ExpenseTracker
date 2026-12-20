"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, ChevronDown, LogOut, Menu, Plus, Settings, ShieldCheck, X } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { useQuickAdd } from "@/components/expenses/quick-add";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { accountNav, isActivePath, memberNav } from "@/lib/site";
import { cn, initials } from "@/lib/utils";

export type MemberUser = { name: string; email: string; role: "CONSUMER" | "ADMIN" };

const iconButton =
  "relative flex size-10 items-center justify-center rounded-[10px] text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/** Website header for signed-in members: the same frame as the public site header. */
export function MemberHeader({ user, unreadCount = 0 }: { user: MemberUser; unreadCount?: number }) {
  const unreadLabel = unreadCount > 99 ? "99+" : String(unreadCount);
  const pathname = usePathname();
  const quickAdd = useQuickAdd();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, startSignOut] = useTransition();
  const signOut = () => startSignOut(() => logoutAction());

  // Close the mobile menu on Escape, or when the layout grows to desktop.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    const query = window.matchMedia("(min-width: 1024px)");
    const onResize = () => query.matches && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    query.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      query.removeEventListener("change", onResize);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md">
      <a
        href="#main"
        className="sr-only z-[70] rounded-lg bg-pine-800 px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="shrink-0 rounded-lg" aria-label="EXPENSE TRACKER home">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden h-full flex-1 lg:block">
          <ul className="flex h-full items-center gap-1">
            {memberNav.map((item) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.href} className="relative flex h-full items-center">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active ? "text-ink" : "text-ink-2/80 hover:bg-paper-2 hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                  {active && <span aria-hidden="true" className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-accent" />}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <Button
            size="sm"
            onClick={quickAdd.open}
            className="mr-1.5 hidden sm:inline-flex"
            leadingIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            Add expense
          </Button>
          <button type="button" onClick={quickAdd.open} aria-label="Add expense" className={cn(iconButton, "sm:hidden")}>
            <Plus className="size-5" aria-hidden="true" />
          </button>
          <Link
            href="/notifications"
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
            aria-current={isActivePath(pathname, "/notifications") ? "page" : undefined}
            className={iconButton}
          >
            <Bell className="size-[18px]" aria-hidden="true" strokeWidth={1.75} />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="tabular absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-paper"
              >
                {unreadLabel}
              </span>
            )}
          </Link>

          <div className="hidden lg:block">
            <Dropdown
              label="Account"
              trigger={(props, { open }) => (
                <button
                  type="button"
                  {...props}
                  className="flex h-10 items-center gap-2 rounded-[10px] pl-1 pr-2 transition-colors hover:bg-paper-2 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <Avatar name={user.name} />
                  <span className="sr-only">Account menu</span>
                  <ChevronDown aria-hidden="true" className={cn("size-4 text-muted transition-transform", open && "rotate-180")} />
                </button>
              )}
            >
              <div className="px-2.5 pb-2 pt-1.5">
                <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                <p className="truncate text-[13px] text-muted">{user.email}</p>
              </div>
              <DropdownSeparator />
              <DropdownItem href="/settings" icon={<Settings aria-hidden="true" />}>
                Settings
              </DropdownItem>
              <DropdownItem href="/notifications" icon={<Bell aria-hidden="true" />}>
                Notifications
              </DropdownItem>
              {user.role === "ADMIN" && (
                <DropdownItem href="/admin" icon={<ShieldCheck aria-hidden="true" />}>
                  Administration
                </DropdownItem>
              )}
              <DropdownSeparator />
              <DropdownItem icon={<LogOut aria-hidden="true" />} disabled={signingOut} onSelect={signOut}>
                {signingOut ? "Signing out…" : "Sign out"}
              </DropdownItem>
            </Dropdown>
          </div>

          <button
            type="button"
            className={cn(iconButton, "-mr-2 lg:hidden")}
            aria-expanded={menuOpen}
            aria-controls="member-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div id="member-menu" className={cn("border-t border-line bg-paper lg:hidden", menuOpen ? "block" : "hidden")}>
        <nav aria-label="Site menu" className="mx-auto flex max-w-[1180px] flex-col px-5 py-3 sm:px-8">
          {[...memberNav, ...accountNav, ...(user.role === "ADMIN" ? [{ label: "Administration", href: "/admin" }] : [])].map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2 py-3 text-[15px] font-medium",
                  active ? "bg-surface text-pine-800 ring-1 ring-line" : "text-ink-2 hover:bg-paper-2",
                )}
              >
                <span className="flex items-center gap-2">
                  {item.label}
                  {item.href === "/notifications" && unreadCount > 0 && (
                    <span className="tabular rounded-full bg-danger px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                      {unreadLabel}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </span>
                {active && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />}
              </Link>
            );
          })}
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pb-2 pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={user.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                <p className="truncate text-[13px] text-muted">{user.email}</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={signOut} loading={signingOut}>
              Sign out
            </Button>
          </div>
        </nav>
      </div>
    </header>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-pine-100 text-[12px] font-semibold text-pine-800 ring-1 ring-pine-200"
    >
      {initials(name)}
    </span>
  );
}
