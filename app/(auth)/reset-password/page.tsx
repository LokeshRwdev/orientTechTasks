"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Layers } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { resetPasswordSchema } from "@/lib/validations/auth";
import type { z } from "zod";

type ResetValues = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetValues) => {
    setErrorMsg(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: values.password,
    });
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    showToast("Password updated successfully");
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-light-surface dark:bg-dark-surface">
      <div className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-8 shadow-sm flex flex-col gap-6">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            cadences
          </span>
        </div>

        <div>
          <h1 className="font-headline text-headline-lg">
            Choose a new password
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            Enter a strong password to secure your account.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded bg-danger-container text-on-danger-container text-body-sm"
          >
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-pw" className="font-body text-label-md">
              New password
            </label>
            <input
              id="new-pw"
              type="password"
              {...form.register("password")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
            {form.formState.errors.password && (
              <p className="text-label-md text-danger">
                {form.formState.errors.password.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-pw" className="font-body text-label-md">
              Confirm password
            </label>
            <input
              id="confirm-pw"
              type="password"
              {...form.register("confirmPassword")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
            {form.formState.errors.confirmPassword && (
              <p className="text-label-md text-danger">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="w-full py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer"
          >
            {form.formState.isSubmitting ? "Saving..." : "Update password"}
          </button>
        </form>
      </div>
    </main>
  );
}
