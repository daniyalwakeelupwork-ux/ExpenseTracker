"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Mail, UserRound } from "lucide-react";
import { registerAction } from "@/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, PasswordInput } from "@/components/ui/input";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { PasswordChecklist } from "./password-checklist";

export function RegisterForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const password = useWatch({ control, name: "password" });

  const onSubmit = async (values: RegisterInput) => {
    setFormError(null);
    const result = await registerAction(values);
    // On success the server signs the user in and redirects.
    if (!result) return;
    for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
      if (field in values) setError(field as keyof RegisterInput, { message }, { shouldFocus: true });
    }
    if (result.error) setFormError(result.error);
  };

  const busy = isSubmitting || (isSubmitSuccessful && !formError && Object.keys(errors).length === 0);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <Field label="Full name" error={errors.name?.message}>
        <Input autoComplete="name" placeholder="Your name" leadingIcon={<UserRound />} {...register("name")} />
      </Field>
      <Field label="Email address" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          leadingIcon={<Mail />}
          {...register("email")}
        />
      </Field>
      <Field label="Password" error={errors.password?.message}>
        <PasswordInput autoComplete="new-password" placeholder="Create a password" leadingIcon={<Lock />} {...register("password")} />
      </Field>
      <PasswordChecklist value={password ?? ""} />
      <Field label="Confirm password" error={errors.confirmPassword?.message}>
        <PasswordInput
          autoComplete="new-password"
          placeholder="Repeat your password"
          leadingIcon={<Lock />}
          {...register("confirmPassword")}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-pine-700 underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
