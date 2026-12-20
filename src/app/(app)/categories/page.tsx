import type { Metadata } from "next";
import { CategoryManager } from "@/components/categories/category-manager";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/server/auth/session";
import { listCategoriesWithUsage } from "@/server/categories";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const user = await requireUser();
  const categories = await listCategoriesWithUsage(db, user.id);

  return (
    <>
      <PageHeader
        title="Categories"
        description="Group your spending. Use the shared categories, or create your own for anything they don’t cover."
      />
      <CategoryManager categories={categories} currency={user.currency} />
    </>
  );
}
