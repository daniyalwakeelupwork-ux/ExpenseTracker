import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { SectionPlaceholder } from "@/components/layout/section-placeholder";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <SectionPlaceholder
      title="Settings"
      description="Manage your profile and preferences."
      icon={<Settings />}
      emptyTitle="Settings are not available yet"
      emptyText="Your profile and preferences will be editable here once accounts exist."
      planned={["Update your name and email", "Change your password", "Choose your currency and date format"]}
    />
  );
}
