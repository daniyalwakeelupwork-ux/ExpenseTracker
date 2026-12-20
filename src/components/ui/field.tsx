"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { CircleExclamationPoint } from "lucide-react";
import { cn } from "@/lib/utils";

type FieldContextValue = { id: string; describedBy?: string; invalid: boolean };

const FieldContext = createContext<FieldContextValue | null>(null);

/** Lets inputs inside a <Field> pick up the generated id and error wiring. */
export function useFieldControl() {
  return useContext(FieldContext);
}

type FieldProps = {
  label: ReactNode;
  children: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  labelAction?: ReactNode;
  className?: string;
  id?: string;
};

/** Label, control, hint and error message, wired up for assistive technology. */
export function Field({ label, children, hint, error, optional, labelAction, className, id }: FieldProps) {
  const generated = useId();
  const controlId = id ?? generated;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <FieldContext.Provider value={{ id: controlId, describedBy, invalid: Boolean(error) }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={controlId} className="text-[13px] font-medium text-ink-2">
            {label}
            {optional && <span className="ml-1.5 font-normal text-faint">Optional</span>}
          </label>
          {labelAction}
        </div>
        {children}
        {error ? (
          <p id={errorId} className="flex items-start gap-1.5 text-[13px] text-danger" role="alert">
            <CircleExclamationPoint aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-[13px] text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
