"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Layers, Moon, Sun } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { forgotPasswordSchema, signInSchema } from "@/lib/validations/auth";
import type { z } from "zod";

type SignInValues = z.infer<typeof signInSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;

const DEMO_ACCOUNTS = [
  { label: "Custom / manual entry", email: "", password: "" },
  {
    label: "Admin — Maya Lin (maya@cadences.io)",
    email: "maya@cadences.io",
    password: "cadencesDemo123!",
  },
  {
    label: "Manager — Claire Dubois (claire@cadences.io)",
    email: "claire@cadences.io",
    password: "cadencesDemo123!",
  },
  {
    label: "Team Lead — Daniel Okafor (daniel@cadences.io)",
    email: "daniel@cadences.io",
    password: "cadencesDemo123!",
  },
  {
    label: "Member — Rafael Morales (rafael@cadences.io)",
    email: "rafael@cadences.io",
    password: "cadencesDemo123!",
  },
  {
    label: "Viewer — Lucas Vance (lucas@cadences.io)",
    email: "lucas@cadences.io",
    password: "cadencesDemo123!",
  },
];

function LoginCard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(() =>
    searchParams.get("error") === "inactive"
      ? "Your account has been deactivated. Contact an administrator."
      : null,
  );

  const signInForm = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const handleDemoSelect = (email: string) => {
    const account = DEMO_ACCOUNTS.find((a) => a.email === email);
    if (!account || !account.email) return;
    signInForm.setValue("email", account.email, { shouldValidate: true });
    signInForm.setValue("password", account.password, { shouldValidate: true });
  };

  const onSignIn = async (values: SignInValues) => {
    setAuthError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setAuthError(error.message);
        return;
      }

      const nextPath = searchParams.get("next");
      const target =
        nextPath && nextPath.startsWith("/") ? nextPath : "/dashboard";
      router.push(target);
      router.refresh();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Check Supabase configuration.",
      );
    }
  };

  const onForgotPassword = async (values: ForgotValues) => {
    setAuthError(null);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        values.email,
        {
          redirectTo,
        },
      );
      if (error) {
        setAuthError(error.message);
        return;
      }
      showToast(`Password reset link sent to ${values.email}`);
      setMode("signin");
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Failed to send password reset email.",
      );
    }
  };

  return (
    <div className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-8 shadow-sm flex flex-col gap-6">
      {/* Brand Mark */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            cadences
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          {theme === "dark" ? (
            <Sun className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Moon className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {authError && (
        <div
          role="alert"
          className="p-3 rounded bg-danger-container text-on-danger-container font-body text-body-sm"
        >
          {authError}
        </div>
      )}

      {mode === "signin" ? (
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Sign in to your workspace
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Manage team responsibilities, tasks, and deadlines.
            </p>
          </div>

          <form
            onSubmit={signInForm.handleSubmit(onSignIn)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-email" className="font-body text-label-md">
                Work email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="maya@cadences.io"
                {...signInForm.register("email")}
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              {signInForm.formState.errors.email && (
                <p className="font-body text-label-md text-danger">
                  {signInForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="font-body text-label-md"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setMode("forgot");
                  }}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  {...signInForm.register("password")}
                  className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 pr-10 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
                  ) : (
                    <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                  )}
                </button>
              </div>
              {signInForm.formState.errors.password && (
                <p className="font-body text-label-md text-danger">
                  {signInForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-role-preview"
                className="font-body text-label-md"
              >
                Seed account quick-fill
              </label>
              <select
                id="auth-role-preview"
                defaultValue=""
                onChange={(e) => handleDemoSelect(e.target.value)}
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-sm text-light-on-surface dark:text-dark-on-surface"
              >
                {DEMO_ACCOUNTS.map((acc) => (
                  <option key={acc.label} value={acc.email}>
                    {acc.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={signInForm.formState.isSubmitting}
              className="w-full py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-body text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container transition-colors duration-state-change disabled:opacity-60 cursor-pointer"
            >
              {signInForm.formState.isSubmitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Reset your password
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
              Enter your work email and we will send a recovery link.
            </p>
          </div>

          <form
            onSubmit={forgotForm.handleSubmit(onForgotPassword)}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reset-email" className="font-body text-label-md">
                Work email
              </label>
              <input
                id="reset-email"
                type="email"
                placeholder="you@cadences.io"
                {...forgotForm.register("email")}
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              {forgotForm.formState.errors.email && (
                <p className="font-body text-label-md text-danger">
                  {forgotForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={forgotForm.formState.isSubmitting}
              className="w-full py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-60 cursor-pointer"
            >
              {forgotForm.formState.isSubmitting
                ? "Sending..."
                : "Send reset link"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setMode("signin");
              }}
              className="w-full py-2 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-body text-label-lg cursor-pointer"
            >
              Back to sign in
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-light-surface dark:bg-dark-surface">
      <Suspense
        fallback={
          <div className="w-full max-w-md h-96 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant animate-pulse" />
        }
      >
        <LoginCard />
      </Suspense>
    </main>
  );
}
