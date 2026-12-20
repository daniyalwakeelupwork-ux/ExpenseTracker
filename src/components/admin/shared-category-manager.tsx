"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis, Lock, Pencil, Plus, Trash } from "lucide-react";
import { createSharedCategoryAction, deleteSharedCategoryAction, updateSharedCategoryAction } from "@/actions/admin";
import { CategoryDialog } from "@/components/categories/category-manager";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { useToast } from "@/components/ui/toast";
import type { SharedCategory } from "@/server/admin/categories";

type Props = { categories: SharedCategory[]; max: number };

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Shared categories with their usage across all accounts, and create / edit / delete for administrators. */
export function SharedCategoryManager({ categories, max }: Props) {
  const [editing, setEditing] = useState<SharedCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<SharedCategory | null>(null);
  const atLimit = categories.length >= max;

  return (
    <>
      <Card>
        <CardHeader
          title="Shared categories"
          description={`${categories.length} of ${max}. Everyone can file expenses and set budgets under these.`}
          action={
            <Button onClick={() => setEditing("new")} disabled={atLimit} leadingIcon={<Plus className="size-4" aria-hidden="true" />}>
              New shared category
            </Button>
          }
        />
        <ul aria-label="Shared categories" className="mt-4 divide-y divide-line/80 border-t border-line">
          {categories.map((c) => {
            const inUse = c.expenseCount > 0 || c.budgetCount > 0;
            return (
              <li key={c.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full ring-2 ring-surface"
                  style={{ backgroundColor: c.color, boxShadow: `0 0 0 3px ${c.color}22` }}
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    <span className="truncate">{c.name}</span>
                    {c.protected && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-normal text-muted">
                        <Lock className="size-3" aria-hidden="true" />
                        Fallback for deleted categories
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {inUse
                      ? [c.expenseCount > 0 && count(c.expenseCount, "expense", "expenses"), c.budgetCount > 0 && count(c.budgetCount, "budget", "budgets")]
                          .filter(Boolean)
                          .join(" · ")
                      : "Not used yet"}
                    {c.personalNameClashes > 0 && ` · ${count(c.personalNameClashes, "person also has", "people also have")} a personal “${c.name}”`}
                  </p>
                </div>
                <Dropdown
                  label={`Actions for ${c.name}`}
                  trigger={(props) => (
                    <button
                      type="button"
                      {...props}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    >
                      <Ellipsis className="size-4" aria-hidden="true" />
                      <span className="sr-only">Actions for {c.name}</span>
                    </button>
                  )}
                >
                  <DropdownItem icon={<Pencil aria-hidden="true" />} onSelect={() => setEditing(c)}>
                    {c.protected ? "Change colour" : "Edit"}
                  </DropdownItem>
                  {!c.protected && (
                    <DropdownItem icon={<Trash aria-hidden="true" />} tone="danger" onSelect={() => setDeleting(c)}>
                      Delete
                    </DropdownItem>
                  )}
                </Dropdown>
              </li>
            );
          })}
        </ul>
      </Card>

      {editing && (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? undefined : editing}
          scopeNote="Everyone will be able to use this category. The change is recorded in the audit log."
          save={(values) =>
            editing === "new" ? createSharedCategoryAction(values) : updateSharedCategoryAction(editing.id, values)
          }
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && <DeleteShared category={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

function DeleteShared({ category, onClose }: { category: SharedCategory; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inUse = category.expenseCount > 0 || category.budgetCount > 0;

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await deleteSharedCategoryAction(category.id);
      if (result.ok) {
        toast({ tone: "success", title: "Category deleted", description: result.message });
        onClose();
        router.refresh();
        return;
      }
      setError(result.error);
    } catch {
      setError("The category could not be deleted. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <ConfirmDialog
      title={`Delete “${category.name}”?`}
      description="It will disappear for everyone. This can’t be undone."
      confirmLabel="Delete category"
      pending={pending}
      confirmDisabled={inUse}
      error={
        error ??
        (inUse
          ? `It’s used by ${[category.expenseCount > 0 && count(category.expenseCount, "expense", "expenses"), category.budgetCount > 0 && count(category.budgetCount, "budget", "budgets")].filter(Boolean).join(" and ")} across all accounts, so it can’t be deleted. You can rename it instead.`
          : null)
      }
      onConfirm={confirm}
      onClose={onClose}
    >
      {!inUse && <p className="text-muted">No expenses or budgets use it, so nobody’s records change.</p>}
    </ConfirmDialog>
  );
}
