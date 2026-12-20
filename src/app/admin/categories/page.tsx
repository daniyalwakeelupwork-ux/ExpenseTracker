import type { Metadata } from "next";
import { SharedCategoryManager } from "@/components/admin/shared-category-manager";
import { PageHeader } from "@/components/ui/page-header";
import { listSharedCategories, MAX_SHARED_CATEGORIES } from "@/server/admin/categories";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Shared categories" };

export default async function AdminCategoriesPage() {
  const categories = await listSharedCategories(db);
  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageHeader
        eyebrow="Administration"
        title="Shared categories"
        description="Categories everyone can use. People can also make personal categories, which only they see and which aren’t listed here."
      />
      <SharedCategoryManager categories={categories} max={MAX_SHARED_CATEGORIES} />
      <p className="text-xs leading-relaxed text-faint">
        A shared category can only be deleted when no expense or budget in any account uses it, so deleting never changes
        anyone’s records. “Other” is kept because expenses from deleted personal categories move into it. Usage figures
        are counts across all accounts.
      </p>
    </div>
  );
}
