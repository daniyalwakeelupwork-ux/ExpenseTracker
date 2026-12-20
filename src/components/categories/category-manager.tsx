"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Ellipsis, Lock, Pencil, Plus, Tags, Trash } from "lucide-react";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction } from "@/actions/categories";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { CATEGORY_COLORS, categoryFormSchema, MAX_CATEGORIES_PER_USER, type CategoryFormInput } from "@/lib/validation/category";

export type ManagedCategory = {
  id: string;
  name: string;
  color: string;
  isSystem: boolean;
  expenseCount: number;
  totalMinor: number;
  budgetCount: number;
};

type Props = { categories: ManagedCategory[]; currency: string };

export function CategoryManager({ categories, currency }: Props) {
  const own = categories.filter((c) => !c.isSystem);
  const shared = categories.filter((c) => c.isSystem);
  const [editing, setEditing] = useState<ManagedCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<ManagedCategory | null>(null);
  const atLimit = own.length >= MAX_CATEGORIES_PER_USER;

  const newButton = (
    <Button
      onClick={() => setEditing("new")}
      disabled={atLimit}
      leadingIcon={<Plus className="size-4" aria-hidden="true" />}
    >
      New category
    </Button>
  );

  return (
    <>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card>
          <CardHeader
            title="Your categories"
            description={
              own.length > 0
                ? `${own.length} of ${MAX_CATEGORIES_PER_USER}. Only you can see and use these.`
                : "Only you can see and use these."
            }
            action={own.length > 0 ? newButton : undefined}
          />
          {own.length === 0 ? (
            <EmptyState
              compact
              className="mt-2"
              icon={<Tags />}
              title="No categories of your own yet"
              description="Create one for anything the shared list doesn’t cover, like Pets, Gifts or Side project."
              action={newButton}
            />
          ) : (
            <ul className="mt-4 divide-y divide-line/80 border-t border-line">
              {own.map((c) => (
                <CategoryRow key={c.id} category={c} currency={currency}>
                  <Dropdown
                    label={`Actions for ${c.name}`}
                    trigger={(props) => (
                      <button
                        type="button"
                        {...props}
                        className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                      >
                        <Ellipsis className="size-4" aria-hidden="true" />
                        <span className="sr-only">Actions for {c.name}</span>
                      </button>
                    )}
                  >
                    <DropdownItem icon={<Pencil aria-hidden="true" />} onSelect={() => setEditing(c)}>
                      Edit
                    </DropdownItem>
                    <DropdownItem icon={<Trash aria-hidden="true" />} tone="danger" onSelect={() => setDeleting(c)}>
                      Delete
                    </DropdownItem>
                  </Dropdown>
                </CategoryRow>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Shared categories"
            description="Available to everyone and managed by administrators. You can file expenses under them but not change them."
          />
          <ul className="mt-4 divide-y divide-line/80 border-t border-line">
            {shared.map((c) => (
              <CategoryRow key={c.id} category={c} currency={currency}>
                <span className="flex size-8 items-center justify-center text-faint" title="Shared category">
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">Shared, can’t be changed</span>
                </span>
              </CategoryRow>
            ))}
          </ul>
        </Card>
      </div>

      {editing && (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && <DeleteCategory category={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}

function CategoryRow({
  category,
  currency,
  children,
}: {
  category: ManagedCategory;
  currency: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-5 py-3 sm:px-6">
      <span
        aria-hidden="true"
        className="size-3 shrink-0 rounded-full ring-2 ring-surface"
        style={{ backgroundColor: category.color, boxShadow: `0 0 0 3px ${category.color}22` }}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{category.name}</p>
        <p className="text-xs text-muted">
          {category.expenseCount === 0
            ? "No expenses yet"
            : `${category.expenseCount.toLocaleString("en-US")} ${category.expenseCount === 1 ? "expense" : "expenses"}`}
          {category.budgetCount > 0 && ` · ${category.budgetCount} ${category.budgetCount === 1 ? "budget" : "budgets"}`}
        </p>
      </div>
      {category.expenseCount > 0 && (
        <span className="tabular shrink-0 text-sm font-medium text-ink-2">{formatMoney(category.totalMinor, currency)}</span>
      )}
      {children}
    </li>
  );
}

type EditableCategory = Pick<ManagedCategory, "id" | "name" | "color" | "expenseCount">;
type SaveResult = { ok: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string };

/**
 * Create or edit a category. Saves the user's own categories by default; the
 * admin area passes `save` and `scopeNote` to manage shared categories.
 */
export function CategoryDialog({
  category,
  onClose,
  save,
  scopeNote = "Only you will see this category.",
}: {
  category?: EditableCategory;
  onClose: () => void;
  save?: (values: CategoryFormInput) => Promise<SaveResult>;
  scopeNote?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const formId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormInput>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: category?.name ?? "",
      color: category?.color ?? CATEGORY_COLORS[3].value,
    },
  });
  const color = useWatch({ control, name: "color" });
  const name = useWatch({ control, name: "name" }) ?? "";

  const onSubmit = async (values: CategoryFormInput) => {
    setFormError(null);
    let result;
    try {
      result = save
        ? await save(values)
        : category
          ? await updateCategoryAction(category.id, values)
          : await createCategoryAction(values);
    } catch {
      setFormError("The category could not be saved. Check your connection and try again.");
      return;
    }
    if (result.ok) {
      toast({ tone: "success", title: category ? "Category updated" : "Category created", description: result.message ?? values.name.trim() });
      onClose();
      router.refresh();
      return;
    }
    for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
      if (field === "name" || field === "color") setError(field, { message });
    }
    setFormError(result.error ?? "The category could not be saved.");
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!isSubmitting}
      title={category ? "Edit category" : "New category"}
      description={
        category && category.expenseCount > 0
          ? `Changes apply to the ${category.expenseCount} ${category.expenseCount === 1 ? "expense" : "expenses"} already filed under it.`
          : scopeNote
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {category ? "Save changes" : "Create category"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Field label="Name" error={errors.name?.message}>
          <Input autoFocus maxLength={40} placeholder="e.g. Pets" {...register("name")} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Colour</legend>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
            {CATEGORY_COLORS.map((c) => (
              <label key={c.value} className="relative flex aspect-square cursor-pointer items-center justify-center">
                <input type="radio" value={c.value} className="peer sr-only" {...register("color")} />
                <span
                  aria-hidden="true"
                  className="size-full rounded-full ring-offset-2 ring-offset-surface transition-shadow peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent"
                  style={{ backgroundColor: c.value }}
                />
                {color === c.value && <Check aria-hidden="true" className="absolute size-3.5 text-white" />}
                <span className="sr-only">{c.label}</span>
              </label>
            ))}
          </div>
          {errors.color?.message && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {errors.color.message}
            </p>
          )}
        </fieldset>
        <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/60 px-4 py-3">
          <span className="text-[13px] text-muted">Preview</span>
          <span className="inline-flex min-w-0 items-center gap-2 text-sm text-ink">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <span className="truncate">{name.trim() || "Category name"}</span>
          </span>
        </div>
      </form>
    </Modal>
  );
}

function DeleteCategory({ category, onClose }: { category: ManagedCategory; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = category.budgetCount > 0;

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await deleteCategoryAction(category.id);
      if (result.ok) {
        toast({ tone: "success", title: "Category deleted", description: result.message ?? category.name });
        onClose();
        router.refresh();
        return;
      }
      setError(result.error ?? "The category could not be deleted.");
    } catch {
      setError("The category could not be deleted. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <ConfirmDialog
      title={`Delete “${category.name}”?`}
      description="This can’t be undone."
      confirmLabel="Delete category"
      pending={pending}
      error={error ?? (blocked ? `This category is used by ${category.budgetCount} budget${category.budgetCount === 1 ? "" : "s"}. Delete those budgets or change their category first.` : null)}
      confirmDisabled={blocked}
      onConfirm={confirm}
      onClose={onClose}
    >
      {!blocked && (
        <p className={cn(category.expenseCount === 0 && "text-muted")}>
          {category.expenseCount === 0
            ? "No expenses are filed under this category."
            : `${category.expenseCount} ${category.expenseCount === 1 ? "expense is" : "expenses are"} filed under it. ${category.expenseCount === 1 ? "It" : "They"} will be moved to the shared “Other” category, not deleted.`}
        </p>
      )}
    </ConfirmDialog>
  );
}
