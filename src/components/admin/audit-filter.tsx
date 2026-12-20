"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { AUDIT_ACTIONS, AUDIT_LABELS, serializeAuditQuery, type AuditQuery } from "@/lib/admin";

export function AuditFilter({ query }: { query: AuditQuery }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="px-5 py-5 sm:max-w-xs sm:px-6" aria-busy={pending}>
      <Field label="Action">
        <Select
          value={query.action}
          onChange={(e) =>
            startTransition(() =>
              router.replace(`/admin/audit${serializeAuditQuery({ action: e.target.value as AuditQuery["action"], page: 1 })}`, { scroll: false }),
            )
          }
          options={[{ value: "", label: "All actions" }, ...AUDIT_ACTIONS.map((a) => ({ value: a, label: AUDIT_LABELS[a] }))]}
        />
      </Field>
    </div>
  );
}
