"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ExpenseFormDialog, type EditableExpense, type ExpenseCategoryOption } from "./expense-form-dialog";

export type QuickAddCategory = ExpenseCategoryOption;

type ExpenseEditorContextValue = {
  open: () => void;
  openEdit: (expense: EditableExpense) => void;
};

const ExpenseEditorContext = createContext<ExpenseEditorContextValue | null>(null);

/** Open the add-expense dialog (header button, dashboard, empty states) or edit an existing expense. */
export function useQuickAdd() {
  const ctx = useContext(ExpenseEditorContext);
  if (!ctx) throw new Error("useQuickAdd must be used inside <QuickAddProvider>");
  return ctx;
}

type ProviderProps = {
  children: ReactNode;
  categories: QuickAddCategory[];
  currency: string;
  today: string;
};

type DialogState = { mode: "closed" } | { mode: "create" } | { mode: "edit"; expense: EditableExpense };

/** Hosts the one add/edit expense dialog so any page or the header can open it. */
export function QuickAddProvider({ children, categories, currency, today }: ProviderProps) {
  const [state, setState] = useState<DialogState>({ mode: "closed" });
  const open = useCallback(() => setState({ mode: "create" }), []);
  const openEdit = useCallback((expense: EditableExpense) => setState({ mode: "edit", expense }), []);
  const value = useMemo(() => ({ open, openEdit }), [open, openEdit]);

  return (
    <ExpenseEditorContext.Provider value={value}>
      {children}
      {state.mode !== "closed" && (
        <ExpenseFormDialog
          key={state.mode === "edit" ? state.expense.id : "new"}
          expense={state.mode === "edit" ? state.expense : undefined}
          onClose={() => setState({ mode: "closed" })}
          categories={categories}
          currency={currency}
          today={today}
        />
      )}
    </ExpenseEditorContext.Provider>
  );
}

/** A button that opens the add-expense dialog. */
export function QuickAddButton({
  children = "Add expense",
  ...props
}: Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const { open } = useQuickAdd();
  return (
    <Button onClick={open} {...props}>
      {children}
    </Button>
  );
}
