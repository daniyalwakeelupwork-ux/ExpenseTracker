import { z } from "zod";
import { normalizeEmail, normalizeName } from "./normalize";

/** bcrypt only uses the first 72 bytes of a password, so cap the length. */
export const PASSWORD_MAX = 72;
export const PASSWORD_MIN = 8;

export const passwordRules = [
  { id: "length", label: `At least ${PASSWORD_MIN} characters`, test: (v: string) => v.length >= PASSWORD_MIN },
  { id: "lower", label: "A lowercase letter", test: (v: string) => /[a-z]/.test(v) },
  { id: "upper", label: "An uppercase letter", test: (v: string) => /[A-Z]/.test(v) },
  { id: "number", label: "A number", test: (v: string) => /\d/.test(v) },
] as const;

export const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer`)
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/\d/, "Include a number");

export const displayName = z
  .string()
  .trim()
  .min(2, "Enter your full name")
  .max(80, "Name must be 80 characters or fewer");

const email = z
  .string()
  .min(1, "Enter your email address")
  .max(254, "Email address is too long")
  .pipe(z.email("Enter a valid email address"));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(PASSWORD_MAX, "Password is too long"),
});

export const registerSchema = z
  .object({
    name: displayName,
    email,
    password: newPassword,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Server-side registration schema: same rules as the form, plus normalisation.
 * Unknown keys (such as a forged `role`) are stripped by z.object.
 */
export const registerServerSchema = z
  .object({
    name: displayName.transform(normalizeName),
    email: z
      .string()
      .trim()
      .max(254, "Email address is too long")
      .pipe(z.email("Enter a valid email address"))
      .transform(normalizeEmail),
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const loginServerSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()).transform(normalizeEmail),
  password: z.string().min(1).max(PASSWORD_MAX),
  callbackUrl: z.string().max(2048).optional(),
});
