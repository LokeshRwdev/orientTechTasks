"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { updateWorkspaceSettingsAction } from "@/actions/settings";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { cn } from "@/lib/utils";
import type {
  NotificationRecord,
  ProfileRecord,
  WorkspaceSettingsRecord,
} from "@/types/cadences";

interface SettingsClientProps {
  currentUser: ProfileRecord;
  settings: WorkspaceSettingsRecord | null;
  notifications: NotificationRecord[];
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
    settings?.company_name ?? "cadences Technologies",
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
      <div className="max-w-3xl w-full mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg">
              Workspace settings
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Configure company profile, theme polarity, and deadline alerts.
            </p>
          </div>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary">
              Sign out
            </Button>
          </form>
        </div>

        {/* Company Profile */}
        <Card className="p-6 flex flex-col gap-4">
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
        <Card className="p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md">Appearance</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Switch between Light mode and Carbon Black Dark mode across all
            cadences screens.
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
        <Card className="p-6 flex flex-col gap-4">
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
