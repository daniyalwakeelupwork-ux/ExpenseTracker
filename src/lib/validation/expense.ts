import { z } from "zod";
import { MAX_AMOUNT_MINOR, parseAmountToMinor } from "@/lib/money";
import { parseDateOnly } from "@/lib/dates";
import { PAYMENT_METHODS } from "@/lib/expense-options";

const paymentValues = PAYMENT_METHODS.map((m) => m.value) as [string, ...string[]];

/** Form-level schema (strings in, as typed by the user). Shared by client and server. */
export const expenseFormSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(120, "Keep the title under 120 characters"),
  amount: z
    .string()
    .trim()
    .min(1, "Enter an amount")
    .refine((v) => parseAmountToMinor(v) !== null, "Enter an amount like 1250 or 1,250.50")
    .refine((v) => (parseAmountToMinor(v) ?? 0) > 0, "Amount must be more than zero")
    .refine((v) => (parseAmountToMinor(v) ?? 0) <= MAX_AMOUNT_MINOR, "Amount is too large"),
  categoryId: z.string().regex(/^[a-f0-9]{24}$/i, "Choose a category"),
  date: z
    .string()
    .refine((v) => parseDateOnly(v) !== null, "Choose a valid date")
    .refine((v) => (parseDateOnly(v)?.getUTCFullYear() ?? 0) >= 2000, "Choose a date after 2000"),
  paymentMethod: z.enum(paymentValues, "Choose a payment method"),
  notes: z.string().trim().max(1000, "Keep notes under 1,000 characters"),
});

export type ExpenseFormInput = z.infer<typeof expenseFormSchema>;
