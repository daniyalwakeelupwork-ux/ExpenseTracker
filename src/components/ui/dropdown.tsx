"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

type DropdownContextValue = { close: () => void };
const DropdownContext = createContext<DropdownContextValue | null>(null);

type TriggerProps = {
  id: string;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  ref: React.RefObject<HTMLButtonElement | null>;
};

type DropdownProps = {
  trigger: (props: TriggerProps, state: { open: boolean }) => ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  side?: "bottom" | "top";
  className?: string;
  label?: string;
};

const ITEM_SELECTOR = '[role="menuitem"]:not([aria-disabled="true"])';

/** Accessible menu button with arrow-key navigation and outside-click dismissal. */
export function Dropdown({ trigger, children, align = "end", side = "bottom", className, label }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const triggerId = useId();
  const menuId = useId();

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? []);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, close]);

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        list[(index + 1) % list.length]?.focus();
        break;
      case "ArrowUp":
        e.preventDefault();
        list[(index - 1 + list.length) % list.length]?.focus();
        break;
      case "Home":
        e.preventDefault();
        list[0]?.focus();
        break;
      case "End":
        e.preventDefault();
        list[list.length - 1]?.focus();
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
    }
  };

  return (
    <DropdownContext.Provider value={{ close: () => close() }}>
      <div ref={rootRef} className="relative inline-flex">
        {trigger({
          id: triggerId,
          "aria-haspopup": "menu",
          "aria-expanded": open,
          "aria-controls": menuId,
          onClick: () => setOpen((o) => !o),
          onKeyDown: (e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
            }
          },
          ref: triggerRef,
        }, { open })}
        {open && (
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            aria-labelledby={label ? undefined : triggerId}
            onKeyDown={onMenuKeyDown}
            className={cn(
              "absolute z-50 min-w-52 animate-rise-in rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-raised)]",
              side === "bottom" ? "top-full mt-2" : "bottom-full mb-2",
              align === "end" ? "right-0" : "left-0",
              className,
            )}
          >
            {children}
          </div>
        )}
      </div>
    </DropdownContext.Provider>
  );
}

type DropdownItemProps = {
  children: ReactNode;
  icon?: ReactNode;
  href?: string;
  onSelect?: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
  hint?: ReactNode;
};

const itemClass =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition-colors " +
  "[&_svg]:size-4 [&_svg]:shrink-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

export function DropdownItem({ children, icon, href, onSelect, tone = "default", disabled, hint }: DropdownItemProps) {
  const ctx = useContext(DropdownContext);
  const toneClass =
    tone === "danger"
      ? "text-danger focus:bg-danger-soft hover:bg-danger-soft"
      : "text-ink-2 focus:bg-paper-2 focus:text-ink hover:bg-paper-2 hover:text-ink [&_svg]:text-muted";

  const content = (
    <>
      {icon}
      <span className="flex-1">{children}</span>
      {hint && <span className="text-xs text-faint">{hint}</span>}
    </>
  );

  if (href && !disabled) {
    return (
      <Link href={href} role="menuitem" tabIndex={-1} className={cn(itemClass, toneClass)} onClick={() => ctx?.close()}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      aria-disabled={disabled || undefined}
      className={cn(itemClass, toneClass)}
      onClick={() => {
        if (disabled) return;
        onSelect?.();
        ctx?.close();
      }}
    >
      {content}
    </button>
  );
}

export function DropdownSeparator() {
  return <div role="separator" className="-mx-1.5 my-1.5 h-px bg-line" />;
}

export function DropdownLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">{children}</div>;
}
