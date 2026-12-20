import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo className="mb-12" />
      <span className="flex size-14 items-center justify-center rounded-2xl border border-line bg-surface text-pine-600 shadow-[var(--shadow-card)]">
        <Compass className="size-6" aria-hidden="true" />
      </span>
      <p className="mt-6 text-[12px] font-semibold uppercase tracking-[0.14em] text-faint">Error 404</p>
      <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.02em]">This page doesn’t exist</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">The link may be out of date, or the page may have moved.</p>
      <ButtonLink href="/dashboard" className="mt-8">
        Back to overview
      </ButtonLink>
    </main>
  );
}
