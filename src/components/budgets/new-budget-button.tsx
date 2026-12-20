"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BudgetFormDialog } from "./budget-form-dialog";

type Props = {
  categories: { id: string; name: string }[];
  currency: string;
  defaultStart: string;
  variant?: "primary" | "secondary";
};

/** Opens the new-budget form and goes to the budget once it's created. */
export function NewBudgetButton({ categories, currency, defaultStart, variant = "primary" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)} leadingIcon={<Plus className="size-4" aria-hidden="true" />}>
        New budget
      </Button>
      {open && (
        <BudgetFormDialog
          categories={categories}
          currency={currency}
          defaultStart={defaultStart}
          onClose={() => setOpen(false)}
          onSaved={(id) => router.push(`/budgets/${id}`)}
        />
      )}
    </>
  );
}
