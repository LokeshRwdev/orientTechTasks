"use client";

import React, { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Kanban,
  List,
  ListFilter,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { NewTaskModal } from "@/components/tasks/NewTaskModal";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import { updateTaskAction } from "@/actions/tasks";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import { useRealtimeWorkspace } from "@/lib/hooks/useRealtimeWorkspace";
import { getDeadlineMeta } from "@/lib/dates";
import {
  cn,
  getPriorityBadgeClass,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_ORDER,
} from "@/lib/utils";
import type {
  NotificationRecord,
  ProfileRecord,
  ProjectRecord,
  ResponsibilityRecord,
  TaskRecord,
} from "@/types/cadences";
import type { TaskStatus } from "@/types/database";

interface TasksClientProps {
  currentUser: ProfileRecord;
  tasks: TaskRecord[];
  users: ProfileRecord[];
  projects: ProjectRecord[];
  responsibilities: ResponsibilityRecord[];
  notifications: NotificationRecord[];
  canCreateTask: boolean;
  canEditTasks: boolean;
}

function TaskCardContent({ task }: { task: TaskRecord }) {
  const meta = getDeadlineMeta(task.due_date, task.status);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {task.task_key}
        </span>
        <Badge className={getPriorityBadgeClass(task.priority)}>
          {PRIORITY_LABELS[task.priority]}
        </Badge>
      </div>
      <h3 className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface leading-snug">
        {task.title}
      </h3>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div
            className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
            style={{ width: `${task.progress}%` }}
          />
        </div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {task.progress}%
        </span>
      </div>
      <div className="flex items-center justify-between pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        <Badge className={meta.badgeClass}>{meta.shortLabel}</Badge>
        <div className="flex items-center">
          {task.assignees.slice(0, 4).map((u) => (
            <Avatar
              key={u.id}
              src={u.avatar_url}
              name={u.full_name}
              size="xs"
              className="-ml-1.5 first:ml-0 border-light-surface-container-lowest dark:border-dark-surface-container-low"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function DraggableTaskCard({
  task,
  disabled,
  onClick,
}: {
  task: TaskRecord;
  disabled: boolean;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: task.id,
      disabled,
    });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={onClick}
      className={cn(
        "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 hover:border-light-primary dark:hover:border-dark-primary cursor-pointer transition-colors duration-state-change",
        isDragging && "opacity-35",
      )}
    >
      <TaskCardContent task={task} />
    </article>
  );
}

function KanbanColumn({
  status,
  tasks,
  canEditTasks,
  onCardClick,
}: {
  status: TaskStatus;
  tasks: TaskRecord[];
  canEditTasks: boolean;
  onCardClick: (taskId: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "bg-light-surface-container-low dark:bg-dark-surface-container rounded-md p-3 border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3 min-h-[380px] transition-colors",
        isOver && "ring-2 ring-light-primary dark:ring-dark-primary",
      )}
    >
      <div className="flex items-center justify-between px-1">
        <h2 className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface font-semibold">
          {STATUS_LABELS[status]}
        </h2>
        <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm tabular-nums">
          {tasks.length}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {tasks.length > 0 ? (
          tasks.map((t) => (
            <DraggableTaskCard
              key={t.id}
              task={t}
              disabled={!canEditTasks}
              onClick={() => onCardClick(t.id)}
            />
          ))
        ) : (
          <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Drop tasks here
          </p>
        )}
      </div>
    </div>
  );
}

export function TasksClient({
  currentUser,
  tasks,
  users,
  projects,
  responsibilities,
  notifications,
  canCreateTask,
  canEditTasks,
}: TasksClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  useRealtimeWorkspace(currentUser.id);

  const [view, setView] = useState<"board" | "list" | "calendar">("board");
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [deadlineFilter, setDeadlineFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sortBy, setSortBy] = useState<"dueDate" | "priority" | "progress">(
    "dueDate",
  );
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(
    searchParams.get("new") === "1",
  );
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tasks) {
      for (const g of t.tags) map.set(g.name, g.name);
    }
    return Array.from(map.values()).sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = tasks.filter((t) => !t.archived);

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.task_key.toLowerCase().includes(q) ||
          t.tags.some((g) => g.name.toLowerCase().includes(q)) ||
          t.assignees.some((a) => a.full_name.toLowerCase().includes(q)),
      );
    }
    if (assigneeFilter) {
      list = list.filter((t) =>
        t.assignees.some((a) => a.id === assigneeFilter),
      );
    }
    if (statusFilter) {
      list = list.filter((t) => t.status === statusFilter);
    }
    if (priorityFilter) {
      list = list.filter((t) => t.priority === priorityFilter);
    }
    if (deadlineFilter) {
      list = list.filter(
        (t) => getDeadlineMeta(t.due_date, t.status).kind === deadlineFilter,
      );
    }
    if (tagFilter) {
      list = list.filter((t) => t.tags.some((g) => g.name === tagFilter));
    }

    const pWeight: Record<string, number> = {
      urgent: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    return [...list].sort((a, b) => {
      if (sortBy === "priority")
        return (pWeight[b.priority] ?? 0) - (pWeight[a.priority] ?? 0);
      if (sortBy === "progress") return b.progress - a.progress;
      return (a.due_date ?? "9999-12-31").localeCompare(
        b.due_date ?? "9999-12-31",
      );
    });
  }, [
    tasks,
    searchQuery,
    assigneeFilter,
    statusFilter,
    priorityFilter,
    deadlineFilter,
    tagFilter,
    sortBy,
  ]);

  const activeDrawerTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? null,
    [tasks, activeTaskId],
  );

  const draggingTask = useMemo(
    () => tasks.find((t) => t.id === draggingTaskId) ?? null,
    [tasks, draggingTaskId],
  );

  const handleDragStart = (e: DragStartEvent) => {
    setDraggingTaskId(String(e.active.id));
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    setDraggingTaskId(null);
    const { active, over } = e;
    if (!over) return;
    const taskId = String(active.id);
    const nextStatus = String(over.id) as TaskStatus;
    if (!STATUS_ORDER.includes(nextStatus)) return;

    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === nextStatus) return;

    const res = await updateTaskAction({ id: taskId, status: nextStatus });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Moved ${task.task_key} to ${STATUS_LABELS[nextStatus]}`);
    router.refresh();
  };

  const monthLabel = new Date(
    calendarMonth.year,
    calendarMonth.month,
    1,
  ).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const firstDayOffset = new Date(
    calendarMonth.year,
    calendarMonth.month,
    1,
  ).getDay();
  const daysInMonth = new Date(
    calendarMonth.year,
    calendarMonth.month + 1,
    0,
  ).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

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
      onOpenNewTask={() => setNewModalOpen(true)}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      canCreateTask={canCreateTask}
    >
      {/* Page Header & View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Tasks
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Showing {filteredTasks.length} tasks across 5 workflow stages
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant self-start">
          <button
            type="button"
            onClick={() => setView("board")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-body text-label-lg transition-colors duration-state-change cursor-pointer",
              view === "board"
                ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface",
            )}
          >
            <Kanban className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Board</span>
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-body text-label-lg transition-colors duration-state-change cursor-pointer",
              view === "list"
                ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface",
            )}
          >
            <List className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setView("calendar")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-body text-label-lg transition-colors duration-state-change cursor-pointer",
              view === "calendar"
                ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface shadow-sm"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface",
            )}
          >
            <CalendarDays className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Calendar</span>
          </button>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <Card className="p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <ListFilter className="w-[18px] h-[18px]" aria-hidden="true" />
          <span className="font-body text-label-md">Filters</span>
        </div>

        <select
          aria-label="Filter by assignee"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
        >
          <option value="">All assignees</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
        >
          <option value="">All statuses</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
        >
          <option value="">All priorities</option>
          {(["urgent", "high", "medium", "low"] as const).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by deadline health"
          value={deadlineFilter}
          onChange={(e) => setDeadlineFilter(e.target.value)}
          className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
        >
          <option value="">Any deadline</option>
          <option value="overdue">Overdue</option>
          <option value="soon">Due soon (0–2d)</option>
          <option value="ontrack">On track</option>
        </select>

        {allTags.length > 0 && (
          <select
            aria-label="Filter by tag"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
          >
            <option value="">All tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
        )}

        <div className="ml-auto flex items-center gap-2">
          <ArrowUpDown
            className="w-[18px] h-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
            aria-hidden="true"
          />
          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "dueDate" | "priority" | "progress")
            }
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm"
          >
            <option value="dueDate">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
            <option value="progress">Sort: Progress</option>
          </select>
        </div>
      </Card>

      {/* Views */}
      {view === "board" ? (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section
            aria-label="Kanban board"
            className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start"
          >
            {STATUS_ORDER.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                tasks={filteredTasks.filter((t) => t.status === status)}
                canEditTasks={canEditTasks}
                onCardClick={(id) => setActiveTaskId(id)}
              />
            ))}
          </section>
          <DragOverlay>
            {draggingTask && (
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary rounded-md p-3.5 shadow-lg scale-[1.02]">
                <TaskCardContent task={draggingTask} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      ) : view === "list" ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={<List className="w-5 h-5" aria-hidden="true" />}
            title="No matching tasks"
            description="Adjust your filters or create a new task to get started."
            action={
              canCreateTask ? (
                <Button onClick={() => setNewModalOpen(true)}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>New task</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <section
            aria-label="Task list table"
            className="w-full overflow-x-auto"
          >
            <Card className="overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant">
                  <tr>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Task
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Status
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Priority
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Assignees
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Deadline
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      Progress
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                  {filteredTasks.map((t) => {
                    const meta = getDeadlineMeta(t.due_date, t.status);
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setActiveTaskId(t.id)}
                        className="hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container cursor-pointer transition-colors duration-state-change"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {t.task_key}
                            </span>
                            <span className="font-body text-body-md font-medium">
                              {t.title}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-body text-body-sm">
                          {STATUS_LABELS[t.status]}
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={getPriorityBadgeClass(t.priority)}>
                            {PRIORITY_LABELS[t.priority]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center">
                            {t.assignees.map((u) => (
                              <Avatar
                                key={u.id}
                                src={u.avatar_url}
                                name={u.full_name}
                                size="xs"
                                className="-ml-1.5 first:ml-0"
                              />
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={meta.badgeClass}>
                            {meta.shortLabel}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 w-24">
                            <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                              <div
                                className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
                                style={{ width: `${t.progress}%` }}
                              />
                            </div>
                            <span className="font-mono text-mono-sm tabular-nums">
                              {t.progress}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          </section>
        )
      ) : (
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-headline text-headline-md">{monthLabel}</h2>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setCalendarMonth((m) =>
                    m.month === 0
                      ? { year: m.year - 1, month: 11 }
                      : { year: m.year, month: m.month - 1 },
                  )
                }
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setCalendarMonth((m) =>
                    m.month === 11
                      ? { year: m.year + 1, month: 0 }
                      : { year: m.year, month: m.month + 1 },
                  )
                }
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className="text-center font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="min-h-[96px] p-2 bg-light-surface-container-low/50 dark:bg-dark-surface-container/40 rounded border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
              />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateStr = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const dayTasks = filteredTasks.filter(
                (t) => t.due_date === dateStr,
              );
              const isToday = dateStr === todayStr;

              return (
                <div
                  key={dateStr}
                  className={cn(
                    "min-h-[96px] p-2 rounded border flex flex-col gap-1",
                    isToday
                      ? "border-light-primary dark:border-dark-primary bg-light-secondary-container/30 dark:bg-dark-secondary-container/20"
                      : "border-light-outline-variant dark:border-dark-outline-variant",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-mono-sm tabular-nums",
                      isToday
                        ? "text-light-primary dark:text-dark-primary font-bold"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant",
                    )}
                  >
                    {day}
                  </span>
                  {dayTasks.map((t) => {
                    const meta = getDeadlineMeta(t.due_date, t.status);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTaskId(t.id)}
                        className={cn(
                          "text-left px-1.5 py-0.5 rounded-sm text-label-md truncate cursor-pointer",
                          meta.badgeClass,
                        )}
                      >
                        {t.task_key} {t.title}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <TaskDetailDrawer
        task={activeDrawerTask}
        users={users}
        currentUserId={currentUser.id}
        canEdit={canEditTasks}
        onClose={() => setActiveTaskId(null)}
        onRefresh={() => router.refresh()}
      />

      <NewTaskModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        users={users}
        projects={projects}
        responsibilities={responsibilities}
        onCreated={() => router.refresh()}
      />
    </AppShell>
  );
}
