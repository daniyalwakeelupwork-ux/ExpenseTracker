"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createBudgetAction, updateBudgetAction } from "@/actions/budgets";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { PERIOD_LABELS } from "@/lib/budget";
import { formatLongDate } from "@/lib/format";
import { formatMoney, parseAmountToMinor } from "@/lib/money";
import { cn } from "@/lib/utils";
import { budgetFormSchema, type BudgetFormInput } from "@/lib/validation/budget";

export type EditableBudget = {
  id: string;
  name: string;
  limitMinor: number;
  scope: "OVERALL" | "CATEGORY";
  category: { id: string; name: string } | null;
  period: "DAILY" | "WEEKLY" | "MONTHLY";
  startDate: string;
  endDate: string | null;
};

type Props = {
  budget?: EditableBudget;
  categories: { id: string; name: string }[];
  currency: string;
  defaultStart: string;
  onClose: () => void;
  onSaved?: (budgetId: string) => void;
};

function currencySymbol(currency: string) {
  return (
    new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? currency
  );
}

export function BudgetFormDialog({ budget, categories, currency, defaultStart, onClose, onSaved }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const formId = useId();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<BudgetFormInput>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: budget
      ? {
          name: budget.name,
          amount: (budget.limitMinor / 100).toFixed(2),
          scope: budget.scope,
          categoryId: budget.category?.id ?? "",
          period: budget.period,
          startDate: budget.startDate,
          ends: budget.endDate ? "on_date" : "never",
          endDate: budget.endDate ?? "",
        }
      : {
          name: "",
          amount: "",
          scope: "OVERALL",
          categoryId: "",
          period: "MONTHLY",
          startDate: defaultStart,
          ends: "never",
          endDate: "",
        },
  });

  const [scope, period, ends, amount, categoryId, startDate, endDate] = useWatch({
    control,
    name: ["scope", "period", "ends", "amount", "categoryId", "startDate", "endDate"],
  });

  const onSubmit = async (values: BudgetFormInput) => {
    setFormError(null);
    let result;
    try {
      result = budget ? await updateBudgetAction(budget.id, values) : await createBudgetAction(values);
    } catch {
      setFormError("The budget could not be saved. Check your connection and try again.");
      return;
    }
    if (result.ok) {
      toast({ tone: "success", title: budget ? "Budget updated" : "Budget created", description: values.name.trim() });
      onClose();
      if (result.budgetId) onSaved?.(result.budgetId);
      router.refresh();
      return;
    }
    for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
      if (field in values) setError(field as keyof BudgetFormInput, { message });
    }
    setFormError(result.error ?? "The budget could not be saved.");
  };

  const limitMinor = parseAmountToMinor(amount ?? "");
  const categoryName = categories.find((c) => c.id === categoryId)?.name;
  const startLabel = /^\d{4}-\d{2}-\d{2}$/.test(startDate ?? "") ? formatLongDate(startDate!) : null;
  const endLabel = ends === "on_date" && /^\d{4}-\d{2}-\d{2}$/.test(endDate ?? "") ? formatLongDate(endDate!) : null;

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!isSubmitting}
      size="lg"
      title={budget ? "Edit budget" : "New budget"}
      description="Set a limit for a day, a week or a month, for all spending or one category."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={isSubmitting}>
            {budget ? "Save changes" : "Create budget"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 sm:grid-cols-2">
        {formError && (
          <Alert tone="error" className="sm:col-span-2">
            {formError}
          </Alert>
        )}

        <Field label="Name" error={errors.name?.message} className="sm:col-span-2">
          <Input autoFocus={!budget} maxLength={60} placeholder="e.g. Household, Groceries & dining" {...register("name")} />
        </Field>

        <Field label="Limit" error={errors.amount?.message}>
          <Input
            inputMode="decimal"
            placeholder="0.00"
            className="tabular"
            leadingIcon={<span className="text-[13px] font-medium not-italic">{currencySymbol(currency)}</span>}
            {...register("amount")}
          />
        </Field>

        <Segmented
          legend="Period"
          register={register("period")}
          value={period}
          options={[
            { value: "DAILY", label: "Daily" },
            { value: "WEEKLY", label: "Weekly" },
            { value: "MONTHLY", label: "Monthly" },
          ]}
        />

        <Segmented
          legend="Covers"
          className="sm:col-span-2"
          register={register("scope")}
          value={scope}
          options={[
            { value: "OVERALL", label: "All spending" },
            { value: "CATEGORY", label: "One category" },
          ]}
        />

        {scope === "CATEGORY" && (
          <Field label="Category" error={errors.categoryId?.message} className="sm:col-span-2">
            <Select
              placeholder="Choose a category"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              {...register("categoryId")}
            />
          </Field>
        )}

        <Field label="Starts" error={errors.startDate?.message}>
          <Input type="date" {...register("startDate")} />
        </Field>

        <Field label="Ends" error={errors.ends?.message}>
          <Select
            options={[
              { value: "never", label: "Keeps repeating" },
              { value: "on_date", label: "On a date" },
            ]}
            {...register("ends")}
          />
        </Field>

        {ends === "on_date" && (
          <Field label="Last day" error={errors.endDate?.message} className="sm:col-span-2" hint="The budget includes this day.">
            <Input type="date" min={startDate} {...register("endDate")} />
          </Field>
        )}

        <div className="rounded-xl border border-line bg-paper/60 px-4 py-3.5 text-[13px] leading-relaxed text-ink-2 sm:col-span-2" aria-live="polite">
          <p className="font-medium text-ink">
            {limitMinor && limitMinor > 0 ? formatMoney(limitMinor, currency) : "Your limit"} {PERIOD_LABELS[period ?? "MONTHLY"].per}
            {scope === "CATEGORY" ? ` on ${categoryName ?? "one category"}` : " across all spending"}
            {startLabel ? `, from ${startLabel}` : ""}
            {ends === "on_date"
              ? endLabel
                ? ` to ${endLabel}.`
                : ", until the last day you choose."
              : ", repeating until you stop it."}
          </p>
          <p className="mt-1 text-muted">
            Periods follow the calendar: {period === "WEEKLY" ? "Monday to Sunday weeks" : period === "DAILY" ? "single days" : "calendar months"}.
            {period !== "DAILY" && " If it starts or ends mid-period, that period is shorter but keeps the full limit."} You’ll see a
            warning at 80% and an alert once spending goes over the limit.
          </p>
        </div>
      </form>
    </Modal>
  );
}

function Segmented({
  legend,
  options,
  value,
  register,
  className,
}: {
  legend: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  register: UseFormRegisterReturn;
  className?: string;
}) {
  return (
    <fieldset className={cn("flex flex-col gap-1.5", className)}>
      <legend className="mb-1.5 text-[13px] font-medium text-ink-2">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-[10px] border border-line bg-paper p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "relative flex h-8 cursor-pointer items-center justify-center rounded-[7px] px-3 text-[13px] font-medium transition-colors",
              "has-[:focus-visible]:shadow-[var(--shadow-focus)]",
              value === o.value ? "bg-surface text-ink shadow-[var(--shadow-card)] ring-1 ring-line" : "text-muted hover:text-ink",
            )}
          >
            <input type="radio" value={o.value} className="sr-only" {...register} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
