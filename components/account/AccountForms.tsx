"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Phone } from "lucide-react";
import type { z } from "zod";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/providers/ToastProvider";
import {
  updateOwnPasswordAction,
  updateProfilePhoneAction,
} from "@/actions/people";
import { resetPasswordSchema } from "@/lib/validations/auth";
import { cn } from "@/lib/utils";

type PasswordFormValues = z.infer<typeof resetPasswordSchema>;

interface PhoneFormProps {
  userId?: string;
  initialPhone: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
  compact?: boolean;
}

/** Shared form for updating the signed-in or managed user's phone number. */
export function PhoneForm({
  userId,
  initialPhone,
  onSaved,
  onCancel,
  compact = false,
}: PhoneFormProps) {
  const { showToast } = useToast();
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateProfilePhoneAction({
      user_id: userId,
      phone: phone.trim() || null,
    });
    setSaving(false);

    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }

    showToast("Phone number updated");
    onSaved?.();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "flex flex-col gap-2",
        compact ? "sm:flex-row sm:items-center" : "gap-1.5",
      )}
    >
      {!compact && (
        <label htmlFor="account-phone" className="font-body text-label-md">
          Phone number
        </label>
      )}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Phone
            className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={compact ? "profile-phone-input" : "account-phone"}
            type="tel"
            maxLength={40}
            aria-label="Phone number"
            placeholder="e.g. +1 (555) 123-4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-9 pr-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
        </div>
        <Button type="submit" size={compact ? "sm" : "md"} disabled={saving}>
          {saving ? "Saving..." : "Save phone"}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            size={compact ? "sm" : "md"}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Shared form allowing the signed-in user to update their account password. */
export function UpdatePasswordForm({ onSaved }: { onSaved?: () => void }) {
  const { showToast } = useToast();
  const [showPasswords, setShowPasswords] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<PasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: PasswordFormValues) => {
    setErrorMsg(null);
    const res = await updateOwnPasswordAction(values);
    if (!res.ok) {
      setErrorMsg(res.error);
      showToast(res.error, { variant: "error" });
      return;
    }

    form.reset();
    showToast("Password updated successfully");
    onSaved?.();
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded bg-danger-container text-on-danger-container text-body-sm"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="account-new-password" className="font-body text-label-md">
            New password
          </label>
          <div className="relative">
            <KeyRound
              className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="account-new-password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              {...form.register("password")}
              className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-9 pr-10 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface cursor-pointer"
            >
              {showPasswords ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {form.formState.errors.password && (
            <p className="text-label-md text-danger">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="account-confirm-password"
            className="font-body text-label-md"
          >
            Confirm new password
          </label>
          <input
            id="account-confirm-password"
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter new password"
            {...form.register("confirmPassword")}
            className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
          />
          {form.formState.errors.confirmPassword && (
            <p className="text-label-md text-danger">
              {form.formState.errors.confirmPassword.message}
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Updating..." : "Update password"}
        </Button>
      </div>
    </form>
  );
}
