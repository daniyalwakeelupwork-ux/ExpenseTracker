import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { designSystemEnabled } from "@/lib/config";
import { PageHeader } from "@/components/ui/page-header";
import { Showcase } from "./showcase";

export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

export default function DesignSystemPage() {
  // Development aid only: hidden in production builds (see designSystemEnabled).
  if (!designSystemEnabled()) notFound();
  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow="Internal reference"
        title="Design system"
        description="The shared components every page is built from. Used for visual review during development."
      />
      <Showcase />
    </div>
  );
}
