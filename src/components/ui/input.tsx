"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";

export const controlStyles =
  "w-full rounded-[10px] border border-line bg-surface text-[15px] text-ink shadow-hairline sm:text-sm " +
  "placeholder:text-faint transition-[border-color,box-shadow] duration-150 " +
  "hover:border-line-strong focus:border-accent focus:outline-none focus:shadow-[var(--shadow-focus)] " +
  "disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted " +
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus:shadow-[0_0_0_3px_rgb(173_63_44/0.18)]";

type InputProps = ComponentProps<"input"> & {
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  invalid?: boolean;
};

export function Input({ className, leadingIcon, trailing, invalid, id, ...props }: InputProps) {
  const field = useFieldControl();
  const isInvalid = invalid ?? field?.invalid ?? false;

  return (
    <div className="relative">
      {leadingIcon && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-faint [&_svg]:size-4">
          {leadingIcon}
        </span>
      )}
      <input
        id={id ?? field?.id}
        aria-invalid={isInvalid || undefined}
        aria-describedby={field?.describedBy}
        className={cn(controlStyles, "h-10 px-3", leadingIcon && "pl-9", trailing && "pr-11", className)}
        {...props}
      />
      {trailing && <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span>}
    </div>
  );
}

/** Password input with an accessible show/hide toggle. */
export function PasswordInput(props: Omit<InputProps, "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="flex size-8 items-center justify-center rounded-md text-faint transition-colors hover:bg-paper-2 hover:text-ink-2 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      }
    />
  );
}

export function Textarea({ className, id, ...props }: ComponentProps<"textarea">) {
  const field = useFieldControl();
  return (
    <textarea
      id={id ?? field?.id}
      aria-invalid={field?.invalid || undefined}
      aria-describedby={field?.describedBy}
      className={cn(controlStyles, "min-h-24 resize-y px-3 py-2.5 leading-relaxed", className)}
      {...props}
    />
  );
}

export function Checkbox({ className, label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("inline-flex cursor-pointer select-none items-center gap-2.5 text-sm text-ink-2", className)}>
      <input
        type="checkbox"
        className="size-4 cursor-pointer rounded border-line-strong accent-pine-700 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        {...props}
      />
      {label}
    </label>
  );
}
