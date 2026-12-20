import { expect, test } from "@playwright/test";
import { accounts, signIn } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] } });

test("create, use, rename and delete a personal category", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Runs once against its own data");
  await signIn(page, accounts.categories.email);
  await page.goto("/categories");

  const yours = page.locator("section", { has: page.getByRole("heading", { name: "Your categories" }) });
  const shared = page.locator("section", { has: page.getByRole("heading", { name: "Shared categories" }) });
  await expect(yours.getByText("No categories of your own yet")).toBeVisible();
  // The admin tests may add a shared category while this runs, so check the defaults by name.
  for (const name of ["Food", "Transportation", "Housing", "Other"]) {
    await expect(shared.getByRole("listitem").filter({ hasText: name }).first()).toBeVisible();
  }
  await expect(shared.getByRole("button", { name: /Actions for/ })).toHaveCount(0);

  // Shared names are taken.
  await yours.getByRole("button", { name: "New category" }).click();
  const dialog = page.getByRole("dialog", { name: "New category" });
  await dialog.getByLabel("Name").fill("food");
  await dialog.getByRole("button", { name: "Create category" }).click();
  await expect(dialog.getByRole("alert").filter({ hasText: "There’s already a shared category with this name" })).toBeVisible();

  await dialog.getByLabel("Name").fill("Pets");
  await dialog.locator("label", { hasText: "Berry" }).click();
  await expect(dialog.getByLabel("Berry")).toBeChecked();
  await dialog.getByRole("button", { name: "Create category" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Category created" })).toBeVisible();
  await expect(yours.getByRole("listitem").filter({ hasText: "Pets" })).toContainText("No expenses yet");

  // The new category is offered when adding an expense.
  await page.getByRole("banner").getByRole("button", { name: "Add expense" }).click();
  const add = page.getByRole("dialog", { name: "Add an expense" });
  await add.getByLabel("Title").fill("Vet visit");
  await add.getByLabel("Amount").fill("3000");
  await add.getByLabel("Category").selectOption({ label: "Pets" });
  await add.getByRole("button", { name: "Save expense" }).click();
  await expect(add).toBeHidden();
  await expect(yours.getByRole("listitem").filter({ hasText: "Pets" })).toContainText("1 expense");

  // Rename.
  await page.getByRole("button", { name: "Actions for Pets" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: "Edit category" });
  await expect(edit).toContainText("Changes apply to the 1 expense already filed under it.");
  await edit.getByLabel("Name").fill("Pet care");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(edit).toBeHidden();
  await expect(yours.getByRole("listitem").filter({ hasText: "Pet care" })).toBeVisible();

  // Delete: the expense moves to Other rather than disappearing.
  await page.getByRole("button", { name: "Actions for Pet care" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete “Pet care”?" });
  await expect(confirm).toContainText("moved to the shared “Other” category, not deleted");
  await confirm.getByRole("button", { name: "Delete category" }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 expense moved to Other." })).toBeVisible();
  await expect(yours.getByText("No categories of your own yet")).toBeVisible();

  await page.goto("/expenses");
  await expect(page.getByRole("table")).toContainText("Vet visit");
  await expect(page.getByRole("table")).toContainText("Other");
});
