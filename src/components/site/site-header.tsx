"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { publicNav as siteLinks } from "@/lib/site";
import { cn } from "@/lib/utils";

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const query = window.matchMedia("(min-width: 768px)");
    const onResize = () => query.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    query.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      query.removeEventListener("change", onResize);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="rounded-lg" aria-label="EXPENSE TRACKER home">
          <Logo />
        </Link>

        <nav aria-label="Site" className="hidden flex-1 md:block">
          <ul className="flex items-center gap-1">
            {siteLinks.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          {signedIn ? (
            <ButtonLink href="/dashboard">Go to dashboard</ButtonLink>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost">
                Sign in
              </ButtonLink>
              <ButtonLink href="/register">Create account</ButtonLink>
            </>
          )}
        </div>

        <button
          type="button"
          className="-mr-2 ml-auto flex size-10 items-center justify-center rounded-[10px] text-ink-2 hover:bg-paper-2 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] md:hidden"
          aria-expanded={open}
          aria-controls="site-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>

      <div id="site-menu" className={cn("border-t border-line bg-paper md:hidden", open ? "block" : "hidden")}>
        <nav aria-label="Site menu" className="mx-auto flex max-w-[1180px] flex-col px-5 py-3 sm:px-8">
          {siteLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-2 py-3 text-[15px] font-medium text-ink-2 hover:bg-paper-2"
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-3 flex flex-col gap-2 border-t border-line pt-4 pb-2">
            {signedIn ? (
              <ButtonLink href="/dashboard" size="lg">
                Go to dashboard
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/register" size="lg">
                  Create account
                </ButtonLink>
                <ButtonLink href="/login" variant="secondary" size="lg">
                  Sign in
                </ButtonLink>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
