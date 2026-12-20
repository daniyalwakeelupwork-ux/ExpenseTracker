"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { PAYMENT_METHODS } from "@/lib/expense-options";
import { REPORT_PRESETS, serializeReportFilters, type ReportFilters, type ReportPreset } from "@/lib/report-query";

type Props = {
  filters: ReportFilters;
  categories: { id: string; name: string }[];
  today: string;
};

/** Date range, category and payment method for the report. Changes are applied straight away. */
export function ReportFilterBar({ filters, categories, today }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [custom, setCustom] = useState({ from: filters.from, to: filters.to });
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [showCustom, setShowCustom] = useState(filters.preset === "custom");

  const go = (next: Partial<ReportFilters>) => {
    const qs = serializeReportFilters({ ...filters, ...next });
    startTransition(() => router.replace(`/reports${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  const applyCustom = () => {
    if (!custom.from || !custom.to) return setRangeError("Choose both a start and an end date.");
    if (custom.from > custom.to) return setRangeError("The start date must be on or before the end date.");
    setRangeError(null);
    go({ preset: "custom", from: custom.from, to: custom.to });
  };

  return (
    <Card className="mt-8 px-5 py-5 sm:px-6" aria-busy={pending}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Date range">
          <Select
            value={showCustom ? "custom" : filters.preset}
            onChange={(e) => {
              const value = e.target.value as ReportPreset;
              if (value === "custom") {
                setCustom({ from: filters.from, to: filters.to });
                setRangeError(null);
                setShowCustom(true);
                return;
              }
              setShowCustom(false);
              go({ preset: value });
            }}
            options={REPORT_PRESETS.map((p) => ({ value: p.value, label: p.label }))}
          />
        </Field>
        <Field label="Category">
          <Select
            value={filters.category}
            onChange={(e) => go({ category: e.target.value })}
            options={[{ value: "", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </Field>
        <Field label="Payment method">
          <Select
            value={filters.method}
            onChange={(e) => go({ method: e.target.value as ReportFilters["method"] })}
            options={[{ value: "", label: "All payment methods" }, ...PAYMENT_METHODS.map((m) => ({ value: m.value, label: m.label }))]}
          />
        </Field>
      </div>

      {showCustom && (
        <form
          className="mt-4 grid items-end gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            applyCustom();
          }}
        >
          <Field label="From" error={rangeError ?? undefined}>
            <Input type="date" value={custom.from} max={today} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
          </Field>
          <Field label="To">
            <Input type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
          </Field>
          <Button type="submit" variant="secondary" className={rangeError ? "sm:mb-[26px]" : undefined}>
            Apply range
          </Button>
        </form>
      )}
    </Card>
  );
}
