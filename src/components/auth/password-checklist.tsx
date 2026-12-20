import { Check } from "lucide-react";
import { passwordRules } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";

/** Live checklist of password requirements. */
export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2" aria-label="Password requirements">
      {passwordRules.map((rule) => {
        const met = rule.test(value);
        return (
          <li key={rule.id} className={cn("flex items-center gap-2 text-[13px] transition-colors", met ? "text-positive" : "text-muted")}>
            <span
              aria-hidden="true"
              className={cn(
                "flex size-4 items-center justify-center rounded-full ring-1 transition-colors",
                met ? "bg-positive text-white ring-positive" : "ring-line-strong",
              )}
            >
              {met && <Check className="size-2.5" strokeWidth={3} />}
            </span>
            {rule.label}
            <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
