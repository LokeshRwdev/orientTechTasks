"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Overlays";
import {
  addResponsibilityAction,
  deleteResponsibilityAction,
} from "@/actions/people";
import { createRoleAction, updateRolePermissionsAction } from "@/actions/roles";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import { cn } from "@/lib/utils";
import type {
  NotificationRecord,
  PermissionKey,
  ProfileRecord,
  RoleRecord,
} from "@/types/cadence";
import type { AppRole } from "@/types/database";

const PERMISSIONS: Array<{ key: PermissionKey; label: string; desc: string }> =
  [
    {
      key: "manage_users",
      label: "Manage people & roles",
      desc: "Add, edit, deactivate, and delete team members",
    },
    {
      key: "manage_roles",
      label: "Manage role permissions",
      desc: "Create roles and adjust access control matrices",
    },
    {
      key: "manage_team_tasks",
      label: "Manage team tasks",
      desc: "Create, assign, reassign, and archive any task",
    },
    {
      key: "edit_own_tasks",
      label: "Update own tasks",
      desc: "Change status, check subtasks, and log time on assigned tasks",
    },
    {
      key: "manage_duties",
      label: "Edit responsibilities",
      desc: "Define ongoing duties for roles and team members",
    },
    {
      key: "read_only",
      label: "Read-only access",
      desc: "View dashboards, tasks, and team workload",
    },
  ];

interface RolesClientProps {
  currentUser: ProfileRecord;
  roles: RoleRecord[];
  notifications: Promise<NotificationRecord[]>;
  isAdmin: boolean;
  canManageDuties: boolean;
  canCreateTask: boolean;
}

export function RolesClient({
  currentUser,
  roles,
  notifications,
  isAdmin,
  canManageDuties,
  canCreateTask,
}: RolesClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [activeRoleId, setActiveRoleId] = useState<string>(roles[0]?.id ?? "");
  const [newDuty, setNewDuty] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleSlug, setNewRoleSlug] = useState<AppRole>("member");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedRole = roles.find((r) => r.id === activeRoleId) ?? roles[0];

  const handleTogglePermission = async (key: PermissionKey) => {
    if (!selectedRole || !isAdmin) return;
    const exists = selectedRole.permissions.includes(key);
    const next = exists
      ? selectedRole.permissions.filter((p) => p !== key)
      : [...selectedRole.permissions, key];

    const res = await updateRolePermissionsAction({
      role_id: selectedRole.id,
      permissions: next,
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Updated permissions for ${selectedRole.name}`);
    router.refresh();
  };

  const handleAddDuty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole || !newDuty.trim()) return;
    setSaving(true);
    const res = await addResponsibilityAction({
      title: newDuty.trim(),
      role_id: selectedRole.id,
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewDuty("");
    showToast("Added responsibility");
    router.refresh();
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim() || !newRoleDesc.trim()) return;
    setSaving(true);
    const res = await createRoleAction({
      name: newRoleName.trim(),
      slug: newRoleSlug,
      description: newRoleDesc.trim(),
      permissions: ["edit_own_tasks", "read_only"],
    });
    setSaving(false);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setActiveRoleId(res.data.id);
    setNewRoleName("");
    setNewRoleDesc("");
    setModalOpen(false);
    showToast(`Created role ${newRoleName.trim()}`);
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Role permissions &amp; ongoing duties
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Define access control per role and maintain ongoing responsibilities
            separate from one-off tasks.
          </p>
        </div>

        {isAdmin && (
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Create role</span>
          </Button>
        )}
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Roles List */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          {roles.map((r) => {
            const active = r.id === selectedRole?.id;
            const count = r.memberCount ?? 0;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setActiveRoleId(r.id)}
                className={cn(
                  "w-full text-left p-4 rounded-md border transition-colors duration-state-change cursor-pointer",
                  active
                    ? "bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container"
                    : "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-headline-md">
                    {r.name}
                  </span>
                  <span className="font-mono text-mono-sm tabular-nums">
                    {count} {count === 1 ? "member" : "members"}
                  </span>
                </div>
                <p className="font-body text-body-sm mt-1 opacity-90">
                  {r.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Role Details, Permissions & Responsibilities */}
        {selectedRole && (
          <Card className="lg:col-span-8 p-4 sm:p-6 flex flex-col gap-5 sm:gap-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <h2 className="font-headline text-headline-md">
                  {selectedRole.name} permissions
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedRole.description}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-mono-sm tabular-nums shrink-0">
                {selectedRole.permissions.length}/{PERMISSIONS.length} enabled
              </span>
            </div>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {PERMISSIONS.map((p) => {
                const checked = selectedRole.permissions.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={cn(
                      "flex items-center justify-between gap-4 py-3",
                      isAdmin ? "cursor-pointer" : "cursor-default",
                    )}
                  >
                    <div>
                      <p className="font-body text-label-lg">{p.label}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {p.desc}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isAdmin}
                      onChange={() => handleTogglePermission(p.key)}
                      className="w-5 h-5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary disabled:opacity-60"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <h3 className="font-headline text-headline-md">
                Role responsibilities (
                {selectedRole.responsibilities?.length ?? 0})
              </h3>
              <ul className="flex flex-col gap-2">
                {(selectedRole.responsibilities ?? []).map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                  >
                    <span>{d.title}</span>
                    {canManageDuties && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await deleteResponsibilityAction(d.id);
                          if (res.ok) {
                            showToast("Removed responsibility");
                            router.refresh();
                          }
                        }}
                        aria-label="Remove responsibility"
                        className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                      >
                        <X className="w-[18px] h-[18px]" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>

              {canManageDuties && (
                <form onSubmit={handleAddDuty} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    required
                    value={newDuty}
                    onChange={(e) => setNewDuty(e.target.value)}
                    placeholder={`Add ongoing responsibility for ${selectedRole.name}...`}
                    className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
                  />
                  <Button type="submit" disabled={saving}>
                    Add duty
                  </Button>
                </form>
              )}
            </div>
          </Card>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create custom role"
        titleId="role-modal-title"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateRole} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-role-name" className="font-body text-label-md">
              Role name
            </label>
            <input
              id="new-role-name"
              type="text"
              required
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              placeholder="e.g., QA Lead"
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-role-slug" className="font-body text-label-md">
              Access tier (RLS level)
            </label>
            <select
              id="new-role-slug"
              value={newRoleSlug}
              onChange={(e) => setNewRoleSlug(e.target.value as AppRole)}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="manager">Manager</option>
              <option value="team_lead">Team Lead</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-role-desc" className="font-body text-label-md">
              Summary
            </label>
            <input
              id="new-role-desc"
              type="text"
              required
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              placeholder="Manage release verification and QA checklists"
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create role"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
