import { z } from "zod";
import { parseDateOnly } from "@/lib/dates";
import { MAX_AMOUNT_MINOR, parseAmountToMinor } from "@/lib/money";

const dateString = (required: string) =>
  z
    .string()
    .refine((v) => parseDateOnly(v) !== null, required)
    .refine((v) => (parseDateOnly(v)?.getUTCFullYear() ?? 0) >= 2000, "Choose a date after 2000")
    .refine((v) => (parseDateOnly(v)?.getUTCFullYear() ?? 0) <= 2100, "Choose a date before 2100");

/** Budget form (strings in, as typed). Shared by the browser and the server. */
export const budgetFormSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(60, "Keep the name under 60 characters"),
    amount: z
      .string()
      .trim()
      .min(1, "Enter a limit")
      .refine((v) => parseAmountToMinor(v) !== null, "Enter an amount like 15000 or 15,000.50")
      .refine((v) => (parseAmountToMinor(v) ?? 0) > 0, "The limit must be more than zero")
      .refine((v) => (parseAmountToMinor(v) ?? 0) <= MAX_AMOUNT_MINOR, "The limit is too large"),
    scope: z.enum(["OVERALL", "CATEGORY"], "Choose what the budget covers"),
    categoryId: z.string(),
    period: z.enum(["DAILY", "WEEKLY", "MONTHLY"], "Choose a period"),
    startDate: dateString("Choose a start date"),
    ends: z.enum(["never", "on_date"], "Choose when the budget ends"),
    endDate: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.scope === "CATEGORY" && !/^[a-f0-9]{24}$/i.test(v.categoryId)) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Choose a category" });
    }
    if (v.ends === "on_date") {
      const end = parseDateOnly(v.endDate);
      const start = parseDateOnly(v.startDate);
      if (!end) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Choose an end date" });
      else if (end.getUTCFullYear() > 2100) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Choose a date before 2100" });
      else if (start && end < start) {
        ctx.addIssue({ code: "custom", path: ["endDate"], message: "The end date can’t be before the start date" });
      }
    }
  });

export type BudgetFormInput = z.infer<typeof budgetFormSchema>;
