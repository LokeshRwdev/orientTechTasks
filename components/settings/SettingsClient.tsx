"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Moon, Sun, Upload, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { PhoneForm, UpdatePasswordForm } from "@/components/account/AccountForms";
import { updateWorkspaceSettingsAction } from "@/actions/settings";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { cn } from "@/lib/utils";
import { AVATAR_ACCEPT_ATTR, validateAvatarFile } from "@/lib/storage";
import { getMaxImageUploadMb } from "@/lib/supabase/env";
import type {
  NotificationRecord,
  ProfileRecord,
  WorkspaceSettingsRecord,
} from "@/types/cadence";

interface SettingsClientProps {
  currentUser: ProfileRecord;
  settings: WorkspaceSettingsRecord | null;
  notifications: Promise<NotificationRecord[]>;
  isAdmin: boolean;
  canCreateTask: boolean;
}

export function SettingsClient({
  currentUser,
  settings,
  notifications,
  isAdmin,
  canCreateTask,
}: SettingsClientProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [companyName, setCompanyName] = useState(
    settings?.company_name ?? "OTgrip Tasks",
  );
  const [defaultCapacity, setDefaultCapacity] = useState(
    settings?.default_capacity ?? 5,
  );
  const [notifyApproaching, setNotifyApproaching] = useState(
    settings?.notify_approaching ?? true,
  );
  const [notifyOverdue, setNotifyOverdue] = useState(
    settings?.notify_overdue ?? true,
  );
  const [notifyOverload, setNotifyOverload] = useState(
    settings?.notify_overload ?? true,
  );
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validationError = validateAvatarFile(file);
    if (validationError) {
      showToast(validationError, { variant: "error" });
      event.target.value = "";
      return;
    }

    setAvatarUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/people/${currentUser.id}/avatar`, {
        method: "POST",
        body,
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Failed to update profile picture");

      showToast("Profile picture updated");
      router.refresh();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to update profile picture",
        { variant: "error" },
      );
    } finally {
      setAvatarUploading(false);
      event.target.value = "";
    }
  };

  const persistSettings = async (
    overrides?: Partial<WorkspaceSettingsRecord>,
  ) => {
    if (!isAdmin) {
      showToast("Only Admins can save workspace-wide settings", {
        variant: "error",
      });
      return;
    }
    setSaving(true);
    const res = await updateWorkspaceSettingsAction({
      company_name: overrides?.company_name ?? companyName,
      default_capacity: overrides?.default_capacity ?? defaultCapacity,
      warn_approaching_hours: settings?.warn_approaching_hours ?? 48,
      notify_approaching: overrides?.notify_approaching ?? notifyApproaching,
      notify_overdue: overrides?.notify_overdue ?? notifyOverdue,
      notify_overload: overrides?.notify_overload ?? notifyOverload,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast("Workspace settings saved");
    router.refresh();
  };

  return (
    <AppShell
      currentUser={currentUser}
      notifications={notifications}
      onMarkNotificationRead={async (id) => {
        await markNotificationReadAction(id);
        router.refresh();
      }}
      onMarkAllRead={async () => {
        await markAllNotificationsReadAction();
        router.refresh();
      }}
      canCreateTask={canCreateTask}
    >
      <div className="max-w-3xl w-full mx-auto flex flex-col gap-5 sm:gap-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg">Settings</h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Manage your account security, company profile, appearance, and
              deadline alerts.
            </p>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary">
              Sign out
            </Button>
          </form>
        </div>

        {/* My Account & Security (available to every signed-in user) */}
        <Card className="p-4 sm:p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-md">
                My account &amp; security
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Update your contact phone number or change your sign-in password.
              </p>
            </div>
            <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {currentUser.email}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-light-outline-variant dark:border-dark-outline-variant pb-5">
            <div className="relative self-start">
              <Avatar src={currentUser.avatar_url} name={currentUser.full_name} size="2xl" />
              <span className="absolute -bottom-1 -right-1 inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-primary dark:bg-dark-primary text-white border-2 border-light-surface dark:border-dark-surface">
                <Camera className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-headline text-title-md">Profile picture</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Choose a JPG, PNG, WebP, or GIF image. Maximum size is {getMaxImageUploadMb()} MB.
              </p>
            </div>
            <input
              ref={avatarInputRef}
              type="file"
              accept={AVATAR_ACCEPT_ATTR}
              onChange={handleAvatarUpload}
              className="sr-only"
              aria-label="Choose profile picture"
            />
            <div className="flex items-center gap-2 sm:ml-auto">
              {currentUser.avatar_url && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={avatarUploading}
                  onClick={async () => {
                    setAvatarUploading(true);
                    try {
                      const response = await fetch(`/api/people/${currentUser.id}/avatar`, { method: "DELETE" });
                      const result = (await response.json()) as { error?: string };
                      if (!response.ok) throw new Error(result.error || "Failed to remove profile picture");
                      showToast("Profile picture removed");
                      router.refresh();
                    } catch (error) {
                      showToast(error instanceof Error ? error.message : "Failed to remove profile picture", { variant: "error" });
                    } finally {
                      setAvatarUploading(false);
                    }
                  }}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  Remove
                </Button>
              )}
              <Button
                type="button"
                disabled={avatarUploading}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                {avatarUploading ? "Updating..." : currentUser.avatar_url ? "Change picture" : "Add picture"}
              </Button>
            </div>
          </div>

          <PhoneForm
            key={currentUser.phone ?? ""}
            initialPhone={currentUser.phone}
            onSaved={() => router.refresh()}
          />

          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-4 flex flex-col gap-3">
            <div>
              <h3 className="font-headline text-title-md">Change password</h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Choose a new password with at least 8 characters.
              </p>
            </div>
            <UpdatePasswordForm />
          </div>
        </Card>

        {/* Company Profile */}
        <Card className="p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md">Company profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="org-name" className="font-body text-label-md">
                Company name
              </label>
              <input
                id="org-name"
                type="text"
                disabled={!isAdmin}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md disabled:opacity-60"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="org-capacity" className="font-body text-label-md">
                Default workload capacity (tasks/person)
              </label>
              <input
                id="org-capacity"
                type="number"
                min={1}
                max={50}
                disabled={!isAdmin}
                value={defaultCapacity}
                onChange={(e) =>
                  setDefaultCapacity(Number(e.target.value) || 5)
                }
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md tabular-nums disabled:opacity-60"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {!isAdmin && (
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Admin role required to modify company-wide settings.
              </span>
            )}
            <div className="ml-auto">
              <Button
                disabled={!isAdmin || saving}
                onClick={() => persistSettings()}
              >
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </div>
        </Card>

        {/* Appearance */}
        <Card className="p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md">Appearance</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Switch between Light mode and Carbon Black Dark mode across all
            OTgrip Tasks screens.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                setTheme("light");
                showToast("Switched to light mode");
              }}
              className={cn(
                "p-4 rounded-md border bg-light-surface text-light-on-surface flex items-center justify-between cursor-pointer",
                theme === "light"
                  ? "border-light-primary ring-2 ring-light-primary/30"
                  : "border-light-outline-variant",
              )}
            >
              <span className="font-body text-label-lg">Light mode</span>
              <Sun className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setTheme("dark");
                showToast("Switched to dark mode");
              }}
              className={cn(
                "p-4 rounded-md border bg-dark-surface text-dark-on-surface flex items-center justify-between cursor-pointer",
                theme === "dark"
                  ? "border-dark-primary ring-2 ring-dark-primary/30"
                  : "border-dark-outline-variant",
              )}
            >
              <span className="font-body text-label-lg">Carbon Black Dark</span>
              <Moon className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </Card>

        {/* Notification Preferences */}
        <Card className="p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md">
            Deadline &amp; reminder notifications
          </h2>
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-body text-label-lg">
                  Approaching deadlines (48h warning)
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Show amber badge and top-bar alert for tasks due within 2 days
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyApproaching}
                disabled={!isAdmin}
                onChange={(e) => {
                  const val = e.target.checked;
                  setNotifyApproaching(val);
                  persistSettings({ notify_approaching: val });
                }}
                className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
            </label>

            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-body text-label-lg">
                  Overdue task escalation
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Notify assignees when an assigned task passes its due date
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyOverdue}
                disabled={!isAdmin}
                onChange={(e) => {
                  const val = e.target.checked;
                  setNotifyOverdue(val);
                  persistSettings({ notify_overdue: val });
                }}
                className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
            </label>

            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-body text-label-lg">
                  Workload overload alerts
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Highlight team members exceeding active task capacity
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifyOverload}
                disabled={!isAdmin}
                onChange={(e) => {
                  const val = e.target.checked;
                  setNotifyOverload(val);
                  persistSettings({ notify_overload: val });
                }}
                className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
            </label>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
