"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis, Pause, Pencil, Play, Trash } from "lucide-react";
import { deleteBudgetAction, setBudgetActiveAction } from "@/actions/budgets";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { useToast } from "@/components/ui/toast";
import { BudgetFormDialog, type EditableBudget } from "./budget-form-dialog";

type Props = {
  budget: EditableBudget & { isActive: boolean; lifecycle: string };
  categories: { id: string; name: string }[];
  currency: string;
  defaultStart: string;
  /** Show a labelled Edit button next to the menu (detail page). */
  showEditButton?: boolean;
  /** Where to go after deleting (detail page); otherwise the current page refreshes. */
  afterDeleteHref?: string;
};

/** Edit, pause/resume and delete for one budget. */
export function BudgetActions({ budget, categories, currency, defaultStart, showEditButton, afterDeleteHref }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleActive = async () => {
    const next = !budget.isActive;
    try {
      const result = await setBudgetActiveAction(budget.id, next);
      if (result.ok) {
        toast({ tone: "success", title: next ? "Budget resumed" : "Budget paused", description: budget.name });
        router.refresh();
      } else {
        toast({ tone: "error", title: "Couldn’t change the budget", description: result.error });
      }
    } catch {
      toast({ tone: "error", title: "Couldn’t change the budget", description: "Check your connection and try again." });
    }
  };

  const confirmDelete = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await deleteBudgetAction(budget.id);
      if (result.ok) {
        toast({ tone: "success", title: "Budget deleted", description: budget.name });
        setDeleting(false);
        if (afterDeleteHref) router.push(afterDeleteHref);
        else router.refresh();
        return;
      }
      setError(result.error ?? "The budget could not be deleted.");
    } catch {
      setError("The budget could not be deleted. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <>
      <div className="flex items-center gap-2">
        {showEditButton && (
          <Button variant="secondary" onClick={() => setEditing(true)} leadingIcon={<Pencil className="size-4" aria-hidden="true" />}>
            Edit
          </Button>
        )}
        <Dropdown
          label={`Actions for ${budget.name}`}
          trigger={(props) => (
            <button
              type="button"
              {...props}
              className={
                showEditButton
                  ? "flex size-10 items-center justify-center rounded-[10px] border border-line bg-surface text-ink-2 shadow-hairline transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  : "flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              }
            >
              <Ellipsis className="size-4" aria-hidden="true" />
              <span className="sr-only">Actions for {budget.name}</span>
            </button>
          )}
        >
          {!showEditButton && (
            <DropdownItem icon={<Pencil aria-hidden="true" />} onSelect={() => setEditing(true)}>
              Edit
            </DropdownItem>
          )}
          {budget.lifecycle !== "ended" && (
            <DropdownItem
              icon={budget.isActive ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              onSelect={toggleActive}
            >
              {budget.isActive ? "Pause" : "Resume"}
            </DropdownItem>
          )}
          <DropdownSeparator />
          <DropdownItem icon={<Trash aria-hidden="true" />} tone="danger" onSelect={() => setDeleting(true)}>
            Delete
          </DropdownItem>
        </Dropdown>
      </div>

      {editing && (
        <BudgetFormDialog
          budget={budget}
          categories={categories}
          currency={currency}
          defaultStart={defaultStart}
          onClose={() => setEditing(false)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete “${budget.name}”?`}
          description="This can’t be undone."
          confirmLabel="Delete budget"
          pending={pending}
          error={error}
          onConfirm={confirmDelete}
          onClose={() => {
            setDeleting(false);
            setError(null);
          }}
        >
          <p>Your expenses aren’t affected. Only the budget and its alerts are removed.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
