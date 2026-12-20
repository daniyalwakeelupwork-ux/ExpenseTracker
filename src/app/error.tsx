"use client";

import { useEffect } from "react";
import { TriangleExclamationPoint } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl border border-danger/20 bg-danger-soft text-danger">
        <TriangleExclamationPoint className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-6 font-display text-3xl font-medium tracking-[-0.02em]">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-[15px] text-muted">
        The page could not be displayed. Try again, and if the problem continues, return to the overview.
      </p>
      {error.digest && <p className="mt-3 font-mono text-xs text-faint">Reference: {error.digest}</p>}
      <div className="mt-8 flex gap-2">
        <Button variant="secondary" onClick={reset}>
          Try again
        </Button>
        <ButtonLink href="/dashboard">Back to overview</ButtonLink>
      </div>
    </main>
  );
}
