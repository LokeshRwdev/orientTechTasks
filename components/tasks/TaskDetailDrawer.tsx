"use client";

import React, { startTransition, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Copy,
  ExternalLink,
  Layers,
  Pause,
  Play,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Overlays";
import { TaskAttachmentsList } from "@/components/tasks/TaskAttachmentsList";
import { TaskShareControl } from "@/components/tasks/TaskShareControl";
import {
  addCommentAction,
  addSubtaskAction,
  deleteTaskAction,
  duplicateTaskAction,
  removeTaskGroupMemberAction,
  toggleAssigneeAction,
  toggleSubtaskAction,
  toggleTimerAction,
  updateTaskAction,
} from "@/actions/tasks";
import { useToast } from "@/components/providers/ToastProvider";
import {
  formatRelativeTime,
  getDeadlineMeta,
  getRunningText,
} from "@/lib/dates";
import {
  calculateLoggedHours,
  cn,
  getPriorityBadgeClass,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
} from "@/lib/utils";
import type { ProfileRecord, TaskRecord } from "@/types/cadence";
import type { TaskPriority, TaskStatus } from "@/types/database";

interface TaskDetailDrawerProps {
  task: TaskRecord | null;
  users: ProfileRecord[];
  currentUserId: string;
  canEdit: boolean;
  serverNowIso?: string;
  onClose: () => void;
  onRefresh: () => void;
}

export function TaskDetailDrawer({
  task,
  users,
  currentUserId,
  canEdit,
  serverNowIso,
  onClose,
  onRefresh,
}: TaskDetailDrawerProps) {
  const { showToast } = useToast();
  const [commentBody, setCommentBody] = useState("");
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(
    null,
  );

  const isTiming = Boolean(
    task?.time_entries.some((e) => e.user_id === currentUserId && !e.ended_at),
  );

  useEffect(() => {
    if (!isTiming) return;
    const tick = () => startTransition(() => setNowMs(Date.now()));
    tick();
    const interval = setInterval(tick, 5000);
    return () => clearInterval(interval);
  }, [isTiming]);

  if (!task) return null;

  const confirmDelete = confirmDeleteTaskId === task.id;
  const referenceNow = serverNowIso ?? new Date(0).toISOString();
  const referenceMs = nowMs ?? (serverNowIso ? Date.parse(serverNowIso) : 0);

  const meta = getDeadlineMeta(task.due_date, task.status, referenceNow);
  const liveLoggedHours =
    nowMs === null
      ? task.logged_hours
      : calculateLoggedHours(task.time_entries, nowMs);
  const doneSubtasks = task.subtasks.filter((s) => s.is_done).length;

  const handleFieldUpdate = async (
    field: "status" | "priority",
    value: TaskStatus | TaskPriority,
  ) => {
    const res = await updateTaskAction({ id: task.id, [field]: value });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Updated ${task.task_key} ${field}`);
    onRefresh();
  };

  const handleToggleSubtask = async (subId: string, nextDone: boolean) => {
    const res = await toggleSubtaskAction({
      id: subId,
      task_id: task.id,
      is_done: nextDone,
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    onRefresh();
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim()) return;
    const res = await addSubtaskAction({
      task_id: task.id,
      title: newSubtaskTitle.trim(),
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewSubtaskTitle("");
    onRefresh();
  };

  const handleToggleTimer = async () => {
    const res = await toggleTimerAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(
      res.data.running ? `Timer started for ${task.task_key}` : "Timer paused",
    );
    onRefresh();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const res = await addCommentAction({
      task_id: task.id,
      body: commentBody.trim(),
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setCommentBody("");
    showToast("Comment posted");
    onRefresh();
  };

  const handleDuplicate = async () => {
    const res = await duplicateTaskAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Duplicated as ${res.data.task_key}`);
    onClose();
    onRefresh();
  };

  const handleArchive = async () => {
    const res = await updateTaskAction({ id: task.id, archived: true });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    onClose();
    onRefresh();
    showToast(`Archived ${task.task_key}`, {
      onUndo: async () => {
        await updateTaskAction({ id: task.id, archived: false });
        onRefresh();
      },
    });
  };

  const handleDelete = async () => {
    const res = await deleteTaskAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    onClose();
    onRefresh();
    showToast(`Deleted ${res.data.task_key}`);
  };

  return (
    <Drawer
      open={Boolean(task)}
      onClose={onClose}
      labelledBy="drawer-task-title"
    >
      <header className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {task.task_key}
            </span>
            {task.is_group && (
              <Badge className="bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                <Layers className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                Supertask
              </Badge>
            )}
            <Badge className={getPriorityBadgeClass(task.priority)}>
              {PRIORITY_LABELS[task.priority]}
            </Badge>
            <Badge className={meta.badgeClass} dotClass={meta.dotClass}>
              {meta.label}
            </Badge>
          </div>
          <h2
            id="drawer-task-title"
            className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
          >
            {task.title}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {canEdit && <TaskShareControl compact taskId={task.id} taskKey={task.task_key} title={task.title} initialLinkActive={task.publicLinkActive} />}
          {!task.is_group && (
            <Link
              href={`/tasks/${task.id}`}
              title="Open full task page"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </Link>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {task.description || "No description provided."}
      </p>

      {task.parentGroup && (
        <Link
          href={`/tasks/${task.parentGroup.id}`}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-label-md hover:border-light-primary dark:hover:border-dark-primary"
        >
          <Layers className="h-4 w-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
          <span>Part of <strong>{task.parentGroup.title}</strong></span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-4 p-4 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="drawer-status-select"
            className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Status
          </label>
          <select
            id="drawer-status-select"
            value={task.status}
            disabled={!canEdit || task.is_group}
            onChange={(e) =>
              handleFieldUpdate("status", e.target.value as TaskStatus)
            }
            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1.5 text-body-sm"
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="drawer-priority-select"
            className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            Priority
          </label>
          <select
            id="drawer-priority-select"
            value={task.priority}
            disabled={!canEdit || task.is_group}
            onChange={(e) =>
              handleFieldUpdate("priority", e.target.value as TaskPriority)
            }
            className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1.5 text-body-sm"
          >
            {(["low", "medium", "high", "urgent"] as TaskPriority[]).map(
              (p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ),
            )}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Timeline
          </span>
          <span className="font-body text-body-sm">
            {getRunningText(task.start_date, task.created_at, referenceNow)}
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Responsibility
          </span>
          <span className="font-body text-body-sm">
            {task.responsibility?.title ?? task.project?.name ?? "General"}
          </span>
        </div>
      </div>

      {/* Assignees */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-body text-label-lg">
            {task.is_group ? "Contributors" : "Assignees"} ({task.assignees.length})
          </span>
          {canEdit && !task.is_group && (
            <select
              aria-label="Assign or unassign member"
              value=""
              onChange={async (e) => {
                const uid = e.target.value;
                if (!uid) return;
                const res = await toggleAssigneeAction({
                  task_id: task.id,
                  user_id: uid,
                });
                if (res.ok) onRefresh();
                else showToast(res.error, { variant: "error" });
              }}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2 py-1 text-body-sm"
            >
              <option value="">+ Toggle assignee...</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {task.assignees.some((a) => a.id === u.id) ? "✓ " : ""}
                  {u.full_name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {task.assignees.map((u) => (
            <span
              key={u.id}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            >
              <Avatar src={u.avatar_url} name={u.full_name} size="xs" />
              <span>{u.full_name}</span>
            </span>
          ))}
        </div>
      </div>

      {task.is_group && (
        <section className="flex flex-col gap-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-body text-label-lg font-semibold">
                Member tasks ({task.groupMembers.length})
              </h3>
              <p className="mt-0.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Progress and status are summarized from these tasks.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container px-2.5 py-1 font-mono text-label-md text-light-on-secondary-container dark:text-dark-on-secondary-container">
              {task.groupMembers.filter((member) => member.status === "done").length}/{task.groupMembers.length} done
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {task.groupMembers.map((member) => (
              <div
                key={member.id}
                className="flex min-w-0 items-center gap-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {member.task_key}
                    </span>
                    <Link
                      href={`/tasks/${member.id}`}
                      className="min-w-0 truncate font-body text-body-sm font-medium text-light-primary dark:text-dark-primary hover:underline"
                    >
                      {member.title}
                    </Link>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span>{STATUS_LABELS[member.status]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{member.progress}% complete</span>
                    {member.due_date && <><span aria-hidden="true">·</span><span>Due {member.due_date}</span></>}
                  </div>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={async () => {
                      const result = await removeTaskGroupMemberAction({
                        group_id: task.id,
                        task_id: member.id,
                      });
                      if (!result.ok) {
                        showToast(result.error, { variant: "error" });
                        return;
                      }
                      showToast(
                        result.data.groupDissolved
                          ? "The remaining task was ungrouped"
                          : `${member.task_key} removed from supertask`,
                      );
                      onRefresh();
                    }}
                    aria-label={`Remove ${member.task_key} from supertask`}
                    title="Remove from supertask"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high hover:text-danger dark:hover:bg-dark-surface-container-high"
                  >
                    <Unlink className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Progress & Timer */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="font-body text-label-lg">Progress</span>
          <span className="font-mono text-mono-sm tabular-nums">
            {task.progress}%
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-state-change"
            style={{ width: `${task.progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Time logged: {liveLoggedHours.toFixed(1)}h / {task.estimated_hours}h
            est.
          </span>
          {canEdit && !task.is_group && (
            <button
              type="button"
              onClick={handleToggleTimer}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant text-label-md cursor-pointer",
                isTiming
                  ? "bg-danger-container text-on-danger-container"
                  : "bg-light-surface-container-low dark:bg-dark-surface-container",
              )}
            >
              {isTiming ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isTiming ? "Stop timer" : "Start timer"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Checklist subtasks are separate from grouped task records. */}
      {!task.is_group && <div className="flex flex-col gap-2">
        <h3 className="font-body text-label-lg">
          Subtasks ({doneSubtasks}/{task.subtasks.length})
        </h3>
        {task.subtasks.length > 0 ? (
          task.subtasks.map((s) => (
            <label
              key={s.id}
              className="flex items-center gap-2.5 p-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container cursor-pointer"
            >
              <input
                type="checkbox"
                checked={s.is_done}
                disabled={!canEdit}
                onChange={() => handleToggleSubtask(s.id, !s.is_done)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span
                className={cn(
                  "font-body text-body-md",
                  s.is_done &&
                    "line-through text-light-on-surface-variant dark:text-dark-on-surface-variant",
                )}
              >
                {s.title}
              </span>
            </label>
          ))
        ) : (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No subtasks added yet.
          </p>
        )}
        {canEdit && (
          <form onSubmit={handleAddSubtask} className="flex gap-2 pt-1">
            <input
              type="text"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              placeholder="Add subtask..."
              className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
            />
            <Button type="submit" size="sm" variant="secondary">
              Add
            </Button>
          </form>
        )}
      </div>}

      {/* Attachments */}
      <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <TaskAttachmentsList
          taskId={task.id}
          attachments={task.attachments}
          canEdit={canEdit}
          compact
          onChanged={onRefresh}
        />
      </div>

      {/* Status History */}
      <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <h3 className="font-body text-label-lg">Status history</h3>
        {task.activity_logs.length > 0 ? (
          task.activity_logs.slice(0, 5).map((h) => (
            <p
              key={h.id}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              {h.actor?.full_name ?? "System"} · {h.action}
              {h.from_value && h.to_value
                ? ` (${h.from_value} → ${h.to_value})`
                : h.to_value
                  ? ` (${h.to_value})`
                  : ""}{" "}
              · {formatRelativeTime(h.created_at, referenceMs)}
            </p>
          ))
        ) : (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Created {formatRelativeTime(task.created_at, referenceMs)}
          </p>
        )}
      </div>

      {/* Comments */}
      <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
        <h3 className="font-body text-label-lg">
          Comments ({task.comments.length})
        </h3>
        <div className="flex flex-col gap-2">
          {task.comments.map((c) => (
            <div
              key={c.id}
              className="p-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container text-body-sm"
            >
              <span className="font-semibold">
                {c.author?.full_name ?? "Member"}
              </span>{" "}
              ·{" "}
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {formatRelativeTime(c.created_at, referenceMs)}
              </span>
              <p className="mt-1">{c.body}</p>
            </div>
          ))}
        </div>
        {canEdit && (
          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              required
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
            />
            <Button type="submit" size="sm">
              Post
            </Button>
          </form>
        )}
      </div>

      {canEdit && (
        <footer className="mt-auto pt-4 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!task.is_group && (
              <Button variant="secondary" size="sm" onClick={handleDuplicate}>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Duplicate</span>
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleArchive}>
              <Archive className="w-4 h-4" aria-hidden="true" />
              <span>Archive</span>
            </Button>
          </div>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDeleteTaskId(null)}
              >
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleDelete}>
                Confirm
              </Button>
            </div>
          ) : (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmDeleteTaskId(task.id)}
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Delete</span>
            </Button>
          )}
        </footer>
      )}
    </Drawer>
  );
}
