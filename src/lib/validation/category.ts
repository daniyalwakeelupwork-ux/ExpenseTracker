import { z } from "zod";

/**
 * Colours a user can give their own categories. A fixed set keeps every
 * swatch legible on white and distinct from the dashboard's status colours.
 */
export const CATEGORY_COLORS = [
  { value: "#c2410c", label: "Rust" },
  { value: "#a16207", label: "Ochre" },
  { value: "#4d7c0f", label: "Olive" },
  { value: "#0f766e", label: "Teal" },
  { value: "#0e7490", label: "Lagoon" },
  { value: "#1d4ed8", label: "Cobalt" },
  { value: "#4338ca", label: "Indigo" },
  { value: "#7e22ce", label: "Violet" },
  { value: "#be185d", label: "Berry" },
  { value: "#7c2d12", label: "Umber" },
  { value: "#475569", label: "Slate" },
  { value: "#57534e", label: "Stone" },
] as const;

const colorValues = CATEGORY_COLORS.map((c) => c.value) as unknown as [string, ...string[]];

export const MAX_CATEGORIES_PER_USER = 50;

/** Collapse runs of whitespace so "Pet  care" and "Pet care" are the same name. */
export function normalizeCategoryName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export const categoryFormSchema = z.object({
  name: z
    .string()
    .transform(normalizeCategoryName)
    .pipe(
      z
        .string()
        .min(1, "Enter a name")
        .max(40, "Keep the name under 40 characters")
        .regex(/^[\p{L}\p{N} &'().,/-]+$/u, "Use letters, numbers, spaces and & ' ( ) . , / - only"),
    ),
  color: z.enum(colorValues, "Choose a colour"),
});

export type CategoryFormInput = z.input<typeof categoryFormSchema>;
