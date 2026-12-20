"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, Mail } from "lucide-react";
import { loginAction } from "@/actions/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, PasswordInput } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";

type Notice = { tone: "info" | "success"; text: string };

export function LoginForm({ callbackUrl, notice }: { callbackUrl?: string; notice?: Notice }) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginInput) => {
    setFormError(null);
    const result = await loginAction({ ...values, callbackUrl });
    // On success the server redirects; we only get here with an error.
    if (result?.error) setFormError(result.error);
  };

  const busy = isSubmitting || (isSubmitSuccessful && !formError);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      {formError ? (
        <Alert tone="error">{formError}</Alert>
      ) : (
        notice && <Alert tone={notice.tone}>{notice.text}</Alert>
      )}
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
        <PasswordInput autoComplete="current-password" placeholder="Your password" leadingIcon={<Lock />} {...register("password")} />
      </Field>
      <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-muted">
        New here?{" "}
        <Link href="/register" className="font-medium text-pine-700 underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
