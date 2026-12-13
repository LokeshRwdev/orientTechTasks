"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Pencil, Phone, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PhoneForm, UpdatePasswordForm } from "@/components/account/AccountForms";
import {
  addResponsibilityAction,
  deleteResponsibilityAction,
} from "@/actions/people";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import { daysDiffFromToday, getDeadlineMeta } from "@/lib/dates";
import {
  cn,
  getPriorityBadgeClass,
  getRoleBadgeClass,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from "@/lib/utils";
import type {
  NotificationRecord,
  ProfileRecord,
  ResponsibilityRecord,
  TaskRecord,
} from "@/types/cadence";

interface PersonProfilePageClientProps {
  currentUser: ProfileRecord;
  person: ProfileRecord;
  tasks: TaskRecord[];
  responsibilities: ResponsibilityRecord[];
  notifications: NotificationRecord[];
  canManageDuties: boolean;
  canEditMemberPhone: boolean;
  canCreateTask: boolean;
  serverNowIso: string;
}

export function PersonProfilePageClient({
  currentUser,
  person,
  tasks,
  responsibilities,
  notifications,
  canManageDuties,
  canEditMemberPhone,
  canCreateTask,
  serverNowIso,
}: PersonProfilePageClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [newResp, setNewResp] = useState("");
  const [editingPhone, setEditingPhone] = useState(false);
  const isOwnProfile = currentUser.id === person.id;

  const memberTasks = useMemo(
    () =>
      tasks.filter(
        (t) => !t.archived && !t.is_group && t.assignees.some((a) => a.id === person.id),
      ),
    [tasks, person.id],
  );
  const currentTasks = memberTasks.filter((t) => t.status !== "done");
  const completedTasks = memberTasks.filter((t) => t.status === "done");
  const overdueTasks = currentTasks.filter((t) => {
    const d = daysDiffFromToday(t.due_date, serverNowIso);
    return d !== null && d < 0;
  });

  const cap = person.capacity_limit || 5;
  const isOverloaded = currentTasks.length >= cap;
  const workloadPct = Math.min(
    100,
    Math.round((currentTasks.length / cap) * 100),
  );

  const personalResps = responsibilities.filter((r) => r.user_id === person.id);
  const roleResps = responsibilities.filter(
    (r) => person.role_id && r.role_id === person.role_id && !r.user_id,
  );

  const handleAddResp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResp.trim()) return;
    const res = await addResponsibilityAction({
      title: newResp.trim(),
      user_id: person.id,
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewResp("");
    showToast("Responsibility added");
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
      <div className="flex items-center gap-3">
        <Link
          href="/people"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-body text-label-lg transition-colors duration-state-change"
        >
          <ArrowLeft className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>Back to people</span>
        </Link>
      </div>

      {/* Header Card */}
      <Card className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative">
            <Avatar src={person.avatar_url} name={person.full_name} size="2xl" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                {person.full_name}
              </h1>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full font-body text-label-md",
                  getRoleBadgeClass(person.role?.slug),
                )}
              >
                {person.role?.name ?? "Member"}
              </span>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              {person.department || "General"} · {person.email} · Joined{" "}
              {person.joined_on}
            </p>
            <div className="mt-2">
              {editingPhone ? (
                <PhoneForm
                  key={`${person.id}-${person.phone ?? ""}`}
                  compact
                  userId={person.id}
                  initialPhone={person.phone}
                  onSaved={() => {
                    setEditingPhone(false);
                    router.refresh();
                  }}
                  onCancel={() => setEditingPhone(false)}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{person.phone || "No phone added"}</span>
                  {canEditMemberPhone && (
                    <button
                      type="button"
                      onClick={() => setEditingPhone(true)}
                      className="inline-flex items-center gap-1 font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>{person.phone ? "Edit phone" : "Add phone"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-4 sm:gap-6 shrink-0">
          <div className="text-center">
            <p className="font-headline text-headline-lg tabular-nums">
              {currentTasks.length}
            </p>
            <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Current
            </p>
          </div>
          <div className="text-center">
            <p className="font-headline text-headline-lg tabular-nums text-success">
              {completedTasks.length}
            </p>
            <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completed
            </p>
          </div>
          <div className="text-center">
            <p className="font-headline text-headline-lg tabular-nums text-danger">
              {overdueTasks.length}
            </p>
            <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Overdue
            </p>
          </div>
        </div>
      </Card>

      {/* Capacity & Overload Warning */}
        <Card className="p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-md">
              Workload capacity
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {currentTasks.length} active tasks out of {cap} recommended
              capacity
            </p>
          </div>
          {isOverloaded && (
            <Badge className="bg-danger-container text-on-danger-container">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Overload warning</span>
            </Badge>
          )}
        </div>
        <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full",
              isOverloaded
                ? "bg-danger"
                : currentTasks.length >= Math.max(1, cap - 1)
                  ? "bg-warning"
                  : "bg-light-primary dark:bg-dark-primary",
            )}
            style={{ width: `${workloadPct}%` }}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ongoing Responsibilities */}
        <Card className="lg:col-span-5 p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md">
            Responsibilities ({personalResps.length + roleResps.length})
          </h2>

          <div className="flex flex-col gap-2">
            {personalResps.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              >
                <span>{r.title}</span>
                {canManageDuties && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await deleteResponsibilityAction(
                        r.id,
                        person.id,
                      );
                      if (res.ok) {
                        showToast("Responsibility removed");
                        router.refresh();
                      }
                    }}
                    aria-label="Remove responsibility"
                    className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            {roleResps.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 p-3 rounded bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              >
                <span>{r.title}</span>
                <span className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  Role duty
                </span>
              </div>
            ))}
          </div>

          {canManageDuties && (
            <form onSubmit={handleAddResp} className="flex gap-2 pt-1">
              <input
                type="text"
                required
                value={newResp}
                onChange={(e) => setNewResp(e.target.value)}
                placeholder="Add personal responsibility..."
                className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-sm"
              />
              <Button type="submit" size="sm">
                Add
              </Button>
            </form>
          )}
        </Card>

        {/* Current & Completed Tasks */}
        <Card className="lg:col-span-7 p-4 sm:p-6 flex flex-col gap-5">
          <div>
            <h2 className="font-headline text-headline-md">
              Current tasks ({currentTasks.length})
            </h2>
            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant mt-3">
              {currentTasks.length === 0 ? (
                <p className="py-4 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No active tasks assigned.
                </p>
              ) : (
                currentTasks.map((t) => {
                  const meta = getDeadlineMeta(t.due_date, t.status, serverNowIso);
                  return (
                    <Link
                      key={t.id}
                      href={`/tasks/${t.id}`}
                      className="py-3 flex items-center justify-between gap-3 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container px-2 -mx-2 rounded transition-colors duration-state-change"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {t.task_key}
                          </span>
                          <span className="font-body text-title-md truncate">
                            {t.title}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {STATUS_LABELS[t.status]} · {t.progress}% complete
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge className={getPriorityBadgeClass(t.priority)}>
                          {PRIORITY_LABELS[t.priority]}
                        </Badge>
                        <Badge
                          className={meta.badgeClass}
                          dotClass={meta.dotClass}
                        >
                          {meta.shortLabel}
                        </Badge>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <h3 className="font-headline text-headline-md">
              Completed tasks ({completedTasks.length})
            </h3>
            <div className="flex flex-col gap-2 mt-3">
              {completedTasks.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No completed tasks yet.
                </p>
              ) : (
                completedTasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 text-body-sm hover:border-light-primary"
                  >
                    <span className="truncate">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant mr-1.5">
                        {t.task_key}
                      </span>
                      {t.title}
                    </span>
                    <Badge className="bg-success-container text-on-success-container">
                      Done
                    </Badge>
                  </Link>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>

      {isOwnProfile && (
        <Card className="p-4 sm:p-5 flex flex-col gap-3">
          <div>
            <h2 className="font-headline text-headline-md">
              Account security
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Update your sign-in password (minimum 8 characters).
            </p>
          </div>
          <UpdatePasswordForm />
        </Card>
      )}
    </AppShell>
  );
}
