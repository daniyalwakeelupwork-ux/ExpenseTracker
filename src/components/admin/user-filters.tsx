"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { serializeUserQuery, USER_SORTS, type UserQuery } from "@/lib/admin";

/** Search and filters for the user list. State lives in the URL; typing searches after a short pause. */
export function UserFilters({ query }: { query: UserQuery }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(query.q);
  const go = (next: Partial<UserQuery>) => {
    const qs = serializeUserQuery({ ...query, page: 1, ...next });
    startTransition(() => router.replace(`/admin/users${qs}`, { scroll: false }));
  };

  // Search after a short pause in typing.
  useEffect(() => {
    const q = text.trim();
    if (q === query.q) return;
    const t = setTimeout(() => {
      const qs = serializeUserQuery({ ...query, page: 1, q });
      startTransition(() => router.replace(`/admin/users${qs}`, { scroll: false }));
    }, 300);
    return () => clearTimeout(t);
  }, [text, query, router]);

  return (
    <div className="grid gap-4 px-5 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]" aria-busy={pending}>
      <Field label="Search">
        <Input
          type="search"
          value={text}
          maxLength={100}
          placeholder="Name or email"
          onChange={(e) => setText(e.target.value)}
          leadingIcon={<Search className="size-4" aria-hidden="true" />}
          trailing={
            text ? (
              <button type="button" onClick={() => setText("")} className="rounded p-1 text-muted hover:text-ink" aria-label="Clear search">
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : undefined
          }
        />
      </Field>
      <Field label="Role">
        <Select
          value={query.role}
          onChange={(e) => go({ role: e.target.value as UserQuery["role"] })}
          options={[
            { value: "", label: "All roles" },
            { value: "CONSUMER", label: "Consumers" },
            { value: "ADMIN", label: "Administrators" },
          ]}
        />
      </Field>
      <Field label="Status">
        <Select
          value={query.status}
          onChange={(e) => go({ status: e.target.value as UserQuery["status"] })}
          options={[
            { value: "", label: "Any status" },
            { value: "ACTIVE", label: "Active" },
            { value: "BANNED", label: "Banned" },
          ]}
        />
      </Field>
      <Field label="Sort by">
        <Select value={query.sort} onChange={(e) => go({ sort: e.target.value as UserQuery["sort"] })} options={[...USER_SORTS]} />
      </Field>
    </div>
  );
}
