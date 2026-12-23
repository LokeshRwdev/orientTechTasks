"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ExternalLink, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Overlays";
import {
  addResponsibilityAction,
  deleteMemberAction,
  deleteResponsibilityAction,
  toggleMemberStatusAction,
} from "@/actions/people";
import { useToast } from "@/components/providers/ToastProvider";
import { daysDiffFromToday } from "@/lib/dates";
import { STATUS_LABELS } from "@/lib/utils";
import type {
  ProfileRecord,
  ResponsibilityRecord,
  TaskSummary,
} from "@/types/cadence";

interface PersonProfileDrawerProps {
  member: ProfileRecord | null;
  tasks: TaskSummary[];
  responsibilities: ResponsibilityRecord[];
  canManageUsers: boolean;
  canManageDuties: boolean;
  isAdmin: boolean;
  currentUserId: string;
  serverNowIso?: string;
  onClose: () => void;
  onEdit: (member: ProfileRecord) => void;
  onRefresh: () => void;
}

export function PersonProfileDrawer({
  member,
  tasks,
  responsibilities,
  canManageUsers,
  canManageDuties,
  isAdmin,
  currentUserId,
  serverNowIso,
  onClose,
  onEdit,
  onRefresh,
}: PersonProfileDrawerProps) {
  const { showToast } = useToast();
  const [newResp, setNewResp] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!member) return null;

  const memberTasks = tasks.filter(
    (t) => !t.archived && !t.is_group && t.assignees.some((a) => a.id === member.id),
  );
  const activeTasks = memberTasks.filter((t) => t.status !== "done");
  const completedTasks = memberTasks.filter((t) => t.status === "done");
  const overdueTasks = activeTasks.filter((t) => {
    const d = daysDiffFromToday(t.due_date, serverNowIso);
    return d !== null && d < 0;
  });

  const personalResps = responsibilities.filter(
    (r) =>
      r.user_id === member.id ||
      (member.role_id && r.role_id === member.role_id),
  );

  const handleAddResp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResp.trim()) return;
    setSubmitting(true);
    const res = await addResponsibilityAction({
      title: newResp.trim(),
      user_id: member.id,
    });
    setSubmitting(false);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewResp("");
    showToast("Responsibility added");
    onRefresh();
  };

  const handleDeleteResp = async (id: string) => {
    const res = await deleteResponsibilityAction(id, member.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast("Responsibility removed");
    onRefresh();
  };

  const handleToggleStatus = async () => {
    const next = member.status === "active" ? "inactive" : "active";
    const res = await toggleMemberStatusAction(member.id, next);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`${member.full_name} marked ${next}`);
    onRefresh();
  };

  const handleRemoveMember = async () => {
    if (
      !window.confirm(
        `Permanently remove ${member.full_name} and their account? This cannot be undone.`,
      )
    ) {
      return;
    }
    const res = await deleteMemberAction(member.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Removed ${member.full_name}`);
    onClose();
    onRefresh();
  };

  return (
    <Drawer
      open={Boolean(member)}
      onClose={onClose}
      labelledBy="profile-drawer-name"
    >
      <header className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar src={member.avatar_url} name={member.full_name} size="2xl" />
          <div className="min-w-0">
            <h2
              id="profile-drawer-name"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate"
            >
              {member.full_name}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {member.role?.name ?? "Member"} · {member.department || "General"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Link
            href={`/people/${member.id}`}
            title="Open full profile page"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-center">
          <p className="font-headline text-headline-md tabular-nums">
            {activeTasks.length}
          </p>
          <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Current tasks
          </p>
        </div>
        <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-center">
          <p className="font-headline text-headline-md tabular-nums text-success">
            {completedTasks.length}
          </p>
          <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Completed
          </p>
        </div>
        <div className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-center">
          <p className="font-headline text-headline-md tabular-nums text-danger">
            {overdueTasks.length}
          </p>
          <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Overdue
          </p>
        </div>
      </div>

      <div className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-1">
        <span>
          Email:{" "}
          <strong className="text-light-on-surface dark:text-dark-on-surface font-medium">
            {member.email}
          </strong>
        </span>
        <span>
          Phone:{" "}
          <strong className="text-light-on-surface dark:text-dark-on-surface font-medium">
            {member.phone || "—"}
          </strong>{" "}
          · Joined {member.joined_on}
        </span>
      </div>

      {/* Ongoing Responsibilities */}
      <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <h3 className="font-body text-label-lg">
          Ongoing responsibilities ({personalResps.length})
        </h3>
        <ul className="flex flex-col gap-1.5">
          {personalResps.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-sm"
            >
              <span>
                {r.title}
                {r.role_id && !r.user_id && (
                  <span className="ml-1.5 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    (Role duty)
                  </span>
                )}
              </span>
              {canManageDuties && r.user_id && (
                <button
                  type="button"
                  onClick={() => handleDeleteResp(r.id)}
                  aria-label="Remove responsibility"
                  className="text-light-on-surface-variant hover:text-danger cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {canManageDuties && (
          <form onSubmit={handleAddResp} className="flex gap-2">
            <input
              type="text"
              required
              value={newResp}
              onChange={(e) => setNewResp(e.target.value)}
              placeholder="Add ongoing responsibility..."
              className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
            />
            <Button type="submit" size="sm" disabled={submitting}>
              Add
            </Button>
          </form>
        )}
      </div>

      {/* Assigned Tasks */}
      <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <h3 className="font-body text-label-lg">
          Assigned tasks ({activeTasks.length})
        </h3>
        {activeTasks.length > 0 ? (
          activeTasks.map((t) => (
            <Link
              key={t.id}
              href={`/tasks/${t.id}`}
              className="p-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-2 text-body-sm"
            >
              <span className="truncate">
                <span className="font-mono text-mono-sm text-light-on-surface-variant mr-1.5">
                  {t.task_key}
                </span>
                {t.title}
              </span>
              <span className="text-label-md text-light-on-surface-variant shrink-0">
                {STATUS_LABELS[t.status]}
              </span>
            </Link>
          ))
        ) : (
          <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No active tasks assigned.
          </p>
        )}
      </div>

      {canManageUsers && (
        <footer className="mt-auto pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onEdit(member)}
            >
              Edit member
            </Button>
            {member.id !== currentUserId && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleToggleStatus}
              >
                {member.status === "active" ? "Deactivate" : "Reactivate"}
              </Button>
            )}
          </div>
          {isAdmin && member.id !== currentUserId && (
            <Button variant="danger" size="sm" onClick={handleRemoveMember}>
              Remove
            </Button>
          )}
        </footer>
      )}
    </Drawer>
  );
}
