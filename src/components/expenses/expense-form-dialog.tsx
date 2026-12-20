"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink, FileText, ImageIcon, Paperclip, Upload, X } from "lucide-react";
import { createExpenseAction, updateExpenseAction } from "@/actions/expenses";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { PAYMENT_METHODS } from "@/lib/expense-options";
import { checkReceiptFile, formatFileSize, RECEIPT_ACCEPT } from "@/lib/receipts";
import { cn } from "@/lib/utils";
import { expenseFormSchema, type ExpenseFormInput } from "@/lib/validation/expense";

export type ExpenseCategoryOption = { id: string; name: string };

/** The fields of an existing expense the edit form needs. */
export type EditableExpense = {
  id: string;
  title: string;
  amountMinor: number;
  date: string;
  categoryId: string;
  paymentMethod: string;
  notes: string | null;
  receipt: { name: string; mime: string; size: number } | null;
};

type Props = {
  expense?: EditableExpense;
  categories: ExpenseCategoryOption[];
  currency: string;
  today: string;
  onClose: () => void;
};

function currencySymbol(currency: string) {
  return (
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? currency
  );
}

/** Add or edit an expense, including an optional receipt. */
export function ExpenseFormDialog({ expense, categories, currency, today, onClose }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const editing = Boolean(expense);
  const formId = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [removeExisting, setRemoveExisting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormInput>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: expense
      ? {
          title: expense.title,
          amount: (expense.amountMinor / 100).toFixed(2),
          categoryId: expense.categoryId,
          date: expense.date,
          paymentMethod: expense.paymentMethod,
          notes: expense.notes ?? "",
        }
      : { title: "", amount: "", categoryId: "", date: today, paymentMethod: "CASH", notes: "" },
  });

  const onSubmit = async (values: ExpenseFormInput) => {
    if (receiptError) return;
    setFormError(null);
    const form = new FormData();
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    if (receiptFile) form.set("receipt", receiptFile);
    if (editing && removeExisting && !receiptFile) form.set("removeReceipt", "1");

    let result;
    try {
      result = expense ? await updateExpenseAction(expense.id, form) : await createExpenseAction(form);
    } catch {
      setFormError("The expense could not be saved. Check your connection and try again.");
      return;
    }
    if (result.ok) {
      toast({ tone: "success", title: editing ? "Expense updated" : "Expense added", description: values.title });
      onClose();
      router.refresh();
      return;
    }
    for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
      if (field === "receipt") setReceiptError(message);
      else if (field in values) setError(field as keyof ExpenseFormInput, { message });
    }
    setFormError(result.error ?? "The expense could not be saved.");
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!isSubmitting}
      size="lg"
      title={editing ? "Edit expense" : "Add an expense"}
      description={editing ? "Changes are saved to your account only." : "Recorded against your account only."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {editing ? "Save changes" : "Save expense"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <Alert tone="error" className="sm:col-span-2">
            {formError}
          </Alert>
        )}
        <Field label="Title" error={errors.title?.message} className="sm:col-span-2">
          <Input autoFocus={!editing} placeholder="e.g. Groceries at the market" maxLength={120} {...register("title")} />
        </Field>
        <Field label="Amount" error={errors.amount?.message}>
          <Input
            inputMode="decimal"
            placeholder="0.00"
            leadingIcon={<span className="text-[13px] font-medium not-italic">{currencySymbol(currency)}</span>}
            className="tabular"
            {...register("amount")}
          />
        </Field>
        <Field label="Date" error={errors.date?.message}>
          <Input type="date" max={today} {...register("date")} />
        </Field>
        <Field label="Category" error={errors.categoryId?.message}>
          <Select
            placeholder="Choose a category"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            {...register("categoryId")}
          />
        </Field>
        <Field label="Payment method" error={errors.paymentMethod?.message}>
          <Select options={PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))} {...register("paymentMethod")} />
        </Field>
        <Field label="Notes" optional error={errors.notes?.message} className="sm:col-span-2">
          <Textarea rows={3} maxLength={1000} placeholder="Anything worth remembering" {...register("notes")} />
        </Field>
        <ReceiptField
          className="sm:col-span-2"
          existing={expense?.receipt && !removeExisting ? { ...expense.receipt, href: `/api/receipts/${expense.id}` } : null}
          file={receiptFile}
          error={receiptError}
          disabled={isSubmitting}
          onFile={(file) => {
            setReceiptFile(file);
            setReceiptError(file ? checkReceiptFile(file) : null);
          }}
          onRemoveExisting={() => setRemoveExisting(true)}
          removedExisting={Boolean(expense?.receipt) && removeExisting}
          onUndoRemove={() => setRemoveExisting(false)}
        />
      </form>
    </Modal>
  );
}

function FileIcon({ mime }: { mime: string }) {
  return mime === "application/pdf" ? <FileText aria-hidden="true" /> : <ImageIcon aria-hidden="true" />;
}

function ReceiptField({
  className,
  existing,
  file,
  error,
  disabled,
  onFile,
  onRemoveExisting,
  removedExisting,
  onUndoRemove,
}: {
  className?: string;
  existing: { name: string; mime: string; size: number; href: string } | null;
  file: File | null;
  error: string | null;
  disabled: boolean;
  onFile: (file: File | null) => void;
  onRemoveExisting: () => void;
  removedExisting: boolean;
  onUndoRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const pick = (f: File | null) => {
    onFile(f);
    if (inputRef.current && !f) inputRef.current.value = "";
  };

  const tile = (name: string, mime: string, size: number, actions: React.ReactNode) => (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/60 px-3.5 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-pine-600 ring-1 ring-line [&_svg]:size-4">
        <FileIcon mime={mime} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{name}</p>
        <p className="text-xs text-muted">{formatFileSize(size)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}</div>
    </div>
  );

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="text-[13px] font-medium text-ink-2">
          Receipt<span className="ml-1.5 font-normal text-faint">Optional</span>
        </label>
        {removedExisting && !file && (
          <button type="button" onClick={onUndoRemove} className="text-[13px] font-medium text-pine-700 hover:underline">
            Keep current receipt
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={RECEIPT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        aria-describedby={error ? errorId : hintId}
        aria-invalid={error ? true : undefined}
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />

      {file ? (
        tile(
          file.name,
          file.type,
          file.size,
          <Button variant="ghost" size="icon-sm" onClick={() => pick(null)} aria-label="Remove selected file" disabled={disabled}>
            <X className="size-4" aria-hidden="true" />
          </Button>,
        )
      ) : existing ? (
        tile(
          existing.name,
          existing.mime,
          existing.size,
          <>
            <a
              href={existing.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-2 hover:bg-paper-2 hover:text-ink"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              View
            </a>
            <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()} disabled={disabled}>
              Replace
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={onRemoveExisting} aria-label="Remove receipt" disabled={disabled}>
              <X className="size-4" aria-hidden="true" />
            </Button>
          </>,
        )
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files?.[0] ?? null);
          }}
          aria-describedby={hintId}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong bg-paper/40 px-3.5 py-3.5 text-left transition-colors",
            "hover:border-pine-400 hover:bg-pine-50/60 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
            dragging && "border-pine-500 bg-pine-50",
            error && "border-danger",
          )}
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-pine-600 ring-1 ring-line">
            {removedExisting ? <Paperclip className="size-4" aria-hidden="true" /> : <Upload className="size-4" aria-hidden="true" />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ink">
              {removedExisting ? "Receipt will be removed. Attach a new one?" : "Attach a receipt"}
            </span>
            <span className="block text-xs text-muted">Choose a file or drop it here</span>
          </span>
        </button>
      )}

      {error ? (
        <p id={errorId} role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : (
        <p id={hintId} className="text-[13px] text-muted">
          JPG, PNG, WebP or PDF, up to 5 MB. Only you can open it.
        </p>
      )}
    </div>
  );
}
