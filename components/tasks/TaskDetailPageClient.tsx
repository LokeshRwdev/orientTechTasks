"use client";

import React, { startTransition, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Copy,
  CalendarDays,
  History,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Overlays";
import { TaskAttachmentsList } from "@/components/tasks/TaskAttachmentsList";
import { TaskShareControl } from "@/components/tasks/TaskShareControl";
import {
  addCommentAction,
  addSubtaskAction,
  deleteTaskAction,
  duplicateTaskAction,
  toggleAssigneeAction,
  toggleSubtaskAction,
  toggleTimerAction,
  updateTaskAction,
} from "@/actions/tasks";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import { useRealtimeWorkspace } from "@/lib/hooks/useRealtimeWorkspace";
import { LocalDate } from "@/components/ui/LocalDate";
import {
  formatRelativeTime,
  getDeadlineMeta,
  getRunningText,
} from "@/lib/dates";
import {
  calculateLoggedHours,
  cn,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
} from "@/lib/utils";
import type {
  NotificationRecord,
  EventLogRecord,
  ProfileRecord,
  TaskRecord,
} from "@/types/cadence";
import type { TaskPriority, TaskStatus } from "@/types/database";

interface TaskDetailPageClientProps {
  currentUser: ProfileRecord;
  task: TaskRecord;
  allTasks: Array<{ id: string; task_key: string; title: string }>;
  users: ProfileRecord[];
  notifications: Promise<NotificationRecord[]>;
  linkedEvents: EventLogRecord[];
  canEdit: boolean;
  canCreateTask: boolean;
  serverNowIso: string;
}

export function TaskDetailPageClient({
  currentUser,
  task,
  allTasks,
  users,
  notifications,
  linkedEvents,
  canEdit,
  canCreateTask,
  serverNowIso,
}: TaskDetailPageClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  useRealtimeWorkspace(currentUser.id);

  const [newSubtask, setNewSubtask] = useState("");
  const [newComment, setNewComment] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const isTiming = task.time_entries.some(
    (e) => e.user_id === currentUser.id && !e.ended_at,
  );

  useEffect(() => {
    if (!isTiming) return;
    const tick = () => startTransition(() => setNowMs(Date.now()));
    tick();
    const interval = setInterval(tick, 5000);
    return () => clearInterval(interval);
  }, [isTiming]);

  const referenceMs = nowMs ?? Date.parse(serverNowIso);
  const meta = getDeadlineMeta(task.due_date, task.status, serverNowIso);
  const doneSubs = task.subtasks.filter((s) => s.is_done).length;
  const loggedHours =
    nowMs === null
      ? task.logged_hours
      : calculateLoggedHours(task.time_entries, nowMs);
  const estHours = task.estimated_hours || 8;
  const timerPct = Math.min(100, Math.round((loggedHours / estHours) * 100));

  const updateField = async (
    field: "status" | "priority" | "due_date",
    value: string,
  ) => {
    const res = await updateTaskAction({
      id: task.id,
      [field]: value || null,
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Updated ${field.replace("_", " ")}`);
    router.refresh();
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
    router.refresh();
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    const res = await addSubtaskAction({
      task_id: task.id,
      title: newSubtask.trim(),
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewSubtask("");
    showToast("Subtask added");
    router.refresh();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const res = await addCommentAction({
      task_id: task.id,
      body: newComment.trim(),
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setNewComment("");
    showToast("Comment posted");
    router.refresh();
  };

  const handleToggleTimer = async () => {
    const res = await toggleTimerAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(res.data.running ? "Timer started" : "Timer paused");
    router.refresh();
  };

  const handleDuplicate = async () => {
    const res = await duplicateTaskAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Duplicated as ${res.data.task_key}`);
    router.push(`/tasks/${res.data.id}`);
  };

  const handleArchive = async () => {
    const res = await updateTaskAction({ id: task.id, archived: true });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Archived ${task.task_key}`, {
      onUndo: async () => {
        await updateTaskAction({ id: task.id, archived: false });
        router.refresh();
      },
    });
    router.push("/tasks");
  };

  const handleDelete = async () => {
    const res = await deleteTaskAction(task.id);
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    setDeleteOpen(false);
    showToast(`Deleted ${res.data.task_key}`);
    router.push("/tasks");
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
      {/* Contextual Detail Toolbar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-body text-label-lg shrink-0 transition-colors duration-state-change"
          >
            <ArrowLeft className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Back to tasks</span>
          </Link>
          <span className="text-light-outline-variant dark:text-dark-outline-variant hidden sm:inline">
            /
          </span>
          <select
            aria-label="Switch active task"
            value={task.id}
            onChange={(e) => router.push(`/tasks/${e.target.value}`)}
            className="hidden sm:block rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm max-w-xs truncate"
          >
            {allTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.task_key}: {t.title}
              </option>
            ))}
          </select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <TaskShareControl taskId={task.id} taskKey={task.task_key} title={task.title} initialLinkActive={task.publicLinkActive} />
            <Button variant="secondary" onClick={handleDuplicate}>
              <Copy className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>Duplicate</span>
            </Button>
          </div>
        )}
      </div>

      {/* Main Task Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Primary Column */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Task Header Card */}
          <Card className="p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {task.task_key}
                </span>
                {task.is_group && (
                  <span className="font-body text-label-md px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                    Supertask · {task.groupMembers.length} tasks
                  </span>
                )}
                <span className="font-body text-label-md px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {task.project?.name ?? "General"}
                </span>
                <Badge className={meta.badgeClass} dotClass={meta.dotClass}>
                  {meta.label}
                </Badge>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {getRunningText(task.start_date, task.created_at, serverNowIso)}
              </span>
            </div>

            <h1 className="font-headline text-display-lg-mobile sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface text-balance">
              {task.title}
            </h1>

            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-prose text-pretty">
              {task.description || "No description provided."}
            </p>

            {task.parentGroup && (
              <Link
                href={`/tasks/${task.parentGroup.id}`}
                className="inline-flex w-fit items-center gap-2 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-label-md hover:border-light-primary dark:hover:border-dark-primary"
              >
                Part of <strong>{task.parentGroup.title}</strong>
              </Link>
            )}

            {task.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {task.tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="px-2 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm"
                  >
                    #{tag.name}
                  </span>
                ))}
              </div>
            )}
          </Card>

          {task.is_group && (
            <Card className="p-4 sm:p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-headline-md">Member tasks ({task.groupMembers.length})</h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Completion and status are calculated from member tasks.
                  </p>
                </div>
                <span className="shrink-0 font-mono text-mono-sm px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container tabular-nums">
                  {task.groupMembers.filter((member) => member.status === "done").length}/{task.groupMembers.length} done
                </span>
              </div>
              <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {task.groupMembers.map((member) => (
                  <Link key={member.id} href={`/tasks/${member.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-light-primary dark:hover:text-dark-primary">
                    <span className="min-w-0">
                      <span className="mr-2 font-mono text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{member.task_key}</span>
                      <span className="font-body text-body-md font-medium">{member.title}</span>
                    </span>
                    <span className="shrink-0 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {STATUS_LABELS[member.status]} · {member.progress}%
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {/* Subtasks & Checklist */}
          {!task.is_group && (
          <Card className="p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md">
                  Subtasks &amp; checklist
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {task.subtasks.length > 0
                    ? `${doneSubs} of ${task.subtasks.length} completed · Progress auto-calculated`
                    : "No subtasks yet · Add items below"}
                </p>
              </div>
              <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-light-surface-container dark:bg-dark-surface-container tabular-nums">
                {task.progress}%
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-state-change"
                style={{ width: `${task.progress}%` }}
              />
            </div>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {task.subtasks.length > 0 ? (
                task.subtasks.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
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
                    </div>
                    <span
                      className={cn(
                        "font-body text-label-md",
                        s.is_done
                          ? "text-success"
                          : "text-light-on-surface-variant dark:text-dark-on-surface-variant",
                      )}
                    >
                      {s.is_done ? "Done" : "Open"}
                    </span>
                  </label>
                ))
              ) : (
                <p className="py-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Break this task into smaller checklist items.
                </p>
              )}
            </div>

            {canEdit && (
              <form
                onSubmit={handleAddSubtask}
                className="flex items-center gap-2 pt-2"
              >
                <input
                  type="text"
                  required
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a subtask item..."
                  aria-label="New subtask title"
                  className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
                />
                <Button type="submit">
                  <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span>Add item</span>
                </Button>
              </form>
            )}
          </Card>
          )}

          {/* Attachments */}
          {linkedEvents.length > 0 && (
            <Card className="flex flex-col gap-3 p-4 sm:p-6">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
                <h2 className="font-headline text-headline-md">Related events</h2>
              </div>
              <div className="flex flex-col gap-2">
                {linkedEvents.map((event) => (
                  <Link
                    key={event.id}
                    href={`/events/${event.id}`}
                    className="flex items-center justify-between gap-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 hover:border-light-primary dark:hover:border-dark-primary"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body-sm font-medium">{event.title}</span>
                      <span className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <LocalDate value={event.event_date} />
                      </span>
                    </span>
                    <span className="shrink-0 text-label-md text-light-primary dark:text-dark-primary">Open event</span>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {/* Attachments */}
          <Card className="p-4 sm:p-6">
            <TaskAttachmentsList
              taskId={task.id}
              attachments={task.attachments}
              canEdit={canEdit}
              onChanged={() => router.refresh()}
            />
          </Card>

          {/* Comments */}
          <Card className="p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md">Comments</h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {task.comments.length}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {task.comments.length > 0 ? (
                task.comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start gap-3 p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <Avatar
                      src={c.author?.avatar_url}
                      name={c.author?.full_name ?? "Member"}
                      size="sm"
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-label-lg">
                          {c.author?.full_name ?? "Member"}
                        </span>
                        <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {formatRelativeTime(c.created_at, referenceMs)}
                        </span>
                      </div>
                      <p className="font-body text-body-md mt-1">{c.body}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No comments yet.
                </p>
              )}
            </div>

            {canEdit && (
              <form
                onSubmit={handleAddComment}
                className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant"
              >
                <Avatar
                  src={currentUser.avatar_url}
                  name={currentUser.full_name}
                  size="md"
                  className="hidden sm:inline-flex mt-0.5"
                />
                <input
                  type="text"
                  required
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Share an update or mention a teammate..."
                  aria-label="Write a comment"
                  className="flex-1 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
                />
                <Button type="submit">Post comment</Button>
              </form>
            )}
          </Card>

          {/* Activity Log & Status Timeline */}
          <Card className="p-4 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <History
                className="w-5 h-5 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                aria-hidden="true"
              />
              <h2 className="font-headline text-headline-md">
                Activity log &amp; status timeline
              </h2>
            </div>
            <ol className="flex flex-col gap-3 border-l-2 border-light-outline-variant dark:border-dark-outline-variant ml-2.5 pl-4">
              {task.activity_logs.length > 0 ? (
                task.activity_logs.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-light-primary dark:bg-dark-primary border-2 border-light-surface-container-lowest dark:border-dark-surface-container-low" />
                    <p className="font-body text-body-md">
                      <span className="font-semibold">
                        {h.actor?.full_name ?? "System"}
                      </span>{" "}
                      {h.action}
                      {h.from_value && h.to_value
                        ? ` from ${h.from_value} to ${h.to_value}`
                        : h.to_value
                          ? `: ${h.to_value}`
                          : h.from_value
                            ? `: ${h.from_value}`
                            : ""}
                    </p>
                    <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {formatRelativeTime(h.created_at, referenceMs)}
                    </p>
                  </li>
                ))
              ) : (
                <li className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Created {formatRelativeTime(task.created_at, referenceMs)}
                </li>
              )}
            </ol>
          </Card>
        </div>

        {/* Right Metadata Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <Card className="p-5 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md">Task details</h2>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="meta-status"
                className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Status
              </label>
              <select
                id="meta-status"
                value={task.status}
                disabled={!canEdit || task.is_group}
                onChange={(e) =>
                  updateField("status", e.target.value as TaskStatus)
                }
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="meta-priority"
                className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Priority
              </label>
              <select
                id="meta-priority"
                value={task.priority}
                disabled={!canEdit || task.is_group}
                onChange={(e) =>
                  updateField("priority", e.target.value as TaskPriority)
                }
                className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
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

            <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Assignees
              </span>
              <div className="flex flex-col gap-2">
                {task.assignees.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container"
                  >
                    <Link
                      href={`/people/${u.id}`}
                      className="flex items-center gap-2 min-w-0 hover:underline"
                    >
                      <Avatar src={u.avatar_url} name={u.full_name} size="xs" />
                      <span className="font-body text-body-sm truncate">
                        {u.full_name}
                      </span>
                    </Link>
                    {canEdit && !task.is_group && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await toggleAssigneeAction({
                            task_id: task.id,
                            user_id: u.id,
                          });
                          if (res.ok) router.refresh();
                          else showToast(res.error, { variant: "error" });
                        }}
                        aria-label={`Remove ${u.full_name}`}
                        className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-danger cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {canEdit && !task.is_group && (
                <select
                  aria-label="Add or toggle assignee"
                  value=""
                  onChange={async (e) => {
                    const uid = e.target.value;
                    if (!uid) return;
                    const res = await toggleAssigneeAction({
                      task_id: task.id,
                      user_id: uid,
                    });
                    if (res.ok) router.refresh();
                    else showToast(res.error, { variant: "error" });
                  }}
                  className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
                >
                  <option value="">+ Assign / unassign member...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.department || "General"})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Creator
                </span>
                <span className="font-body text-body-sm font-medium">
                  {task.creator?.full_name ?? "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Reviewer
                </span>
                <span className="font-body text-body-sm font-medium">
                  {task.reviewer?.full_name ?? "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Start date
                </span>
                <span className="font-mono text-mono-sm tabular-nums">
                  {task.start_date ?? "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <label
                  htmlFor="meta-due-date"
                  className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  Due date
                </label>
                <input
                  id="meta-due-date"
                  type="date"
                  value={task.due_date ?? ""}
                  disabled={!canEdit || task.is_group}
                  onChange={(e) => updateField("due_date", e.target.value)}
                  className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2 py-1 font-mono text-mono-sm tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Linked responsibility
              </span>
              <span className="font-body text-body-md font-medium">
                {task.responsibility?.title ?? "General"}
              </span>
            </div>
          </Card>

          {/* Time Tracking */}
          <Card className="p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md">Time tracking</h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {loggedHours.toFixed(1)}h / {estHours}h
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-info"
                style={{ width: `${timerPct}%` }}
              />
            </div>
            {canEdit && !task.is_group && (
              <Button
                variant="secondary"
                onClick={handleToggleTimer}
                className="w-full"
              >
                {isTiming ? (
                  <Pause className="w-[18px] h-[18px]" aria-hidden="true" />
                ) : (
                  <Play className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
                <span>{isTiming ? "Stop timer" : "Start timer"}</span>
              </Button>
            )}
          </Card>

          {/* Archive & Delete */}
          {canEdit && (
            <Card className="p-5 flex items-center justify-between gap-3">
              <Button
                variant="secondary"
                onClick={handleArchive}
                className="flex-1"
              >
                <Archive className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Archive</span>
              </Button>
              <Button
                variant="danger"
                onClick={() => setDeleteOpen(true)}
                className="flex-1"
              >
                <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            </Card>
          )}
        </aside>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this task?"
        titleId="delete-modal-title"
        maxWidthClass="max-w-md"
      >
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          This permanently removes {task.task_key} from your workspace,
          including its subtasks and comments.
        </p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete}>
            Confirm delete
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
