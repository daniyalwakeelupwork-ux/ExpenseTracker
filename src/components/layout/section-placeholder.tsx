import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

type SectionPlaceholderProps = {
  title: string;
  description: string;
  icon: ReactNode;
  emptyTitle: string;
  emptyText: string;
  planned: string[];
};

/** Honest placeholder for sections that are scheduled for a later build phase. */
export function SectionPlaceholder({ title, description, icon, emptyTitle, emptyText, planned }: SectionPlaceholderProps) {
  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader title={title} description={description} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <EmptyState icon={icon} title={emptyTitle} description={emptyText} className="py-16 sm:py-20" />
        </Card>
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-ink">What this section will do</h2>
            <Badge tone="warning" dot>
              In progress
            </Badge>
          </div>
          <ul className="mt-4 flex flex-col gap-3">
            {planned.map((item) => (
              <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" strokeWidth={2.5} />
                {item}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
