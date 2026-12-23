"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDndContext,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  GripVertical,
  Kanban,
  Layers,
  ListFilter,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { TaskOverlays } from "@/components/tasks/TaskOverlays";
import { TaskGroupModal } from "@/components/tasks/TaskGroupModal";
import {
  addTaskGroupMemberAction,
  createTaskGroupAction,
  moveTaskGroupStatusAction,
  updateTaskAction,
} from "@/actions/tasks";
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
  TaskSummary,
} from "@/types/cadence";
import type { TaskStatus } from "@/types/database";

interface TasksClientProps {
  currentUser: ProfileRecord;
  tasks: TaskSummary[];
  users: ProfileRecord[];
  projects: ProjectRecord[];
  notifications: Promise<NotificationRecord[]>;
  canCreateTask: boolean;
  canEditTasks: boolean;
  serverNowIso: string;
}

// Drag state changes on every pointer move. Keep stable card contents out of
// those renders while the draggable container tracks position and drop zones.
const TaskCardContent = React.memo(function TaskCardContent({
  task,
  serverNowIso,
}: {
  task: TaskSummary;
  serverNowIso: string;
}) {
  const meta = getDeadlineMeta(task.due_date, task.status, serverNowIso);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="shrink-0 whitespace-nowrap font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {task.task_key}
        </span>
        <div className="flex items-center gap-1.5">
          <Badge className={getPriorityBadgeClass(task.priority)}>
            {PRIORITY_LABELS[task.priority]}
          </Badge>
        </div>
      </div>
      {task.is_group && (
        <div className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full border border-light-primary/25 dark:border-dark-primary/30 bg-light-secondary-container dark:bg-dark-secondary-container px-2.5 py-1.5 text-light-on-secondary-container dark:text-dark-on-secondary-container">
          <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap font-body text-label-sm font-semibold">
            {task.groupMembers.length} member tasks
          </span>
        </div>
      )}
      <h3 className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface leading-snug">
        {task.title}
      </h3>
      {task.is_group && (
        <div className="rounded-md border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/80 dark:bg-dark-surface-container/70 px-2.5 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-body text-label-sm font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Included tasks
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {task.groupMembers.filter((member) => member.status === "done").length}/{task.groupMembers.length} done
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {task.groupMembers.slice(0, 2).map((member) => (
              <div key={member.id} className="flex min-w-0 items-center gap-1.5">
                {member.status === "done" ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0 text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60" aria-hidden="true" />
                )}
                <span className="font-body text-label-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {member.title}
                </span>
              </div>
            ))}
            {task.groupMembers.length > 2 && (
              <span className="pl-5 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                +{task.groupMembers.length - 2} more tasks
              </span>
            )}
          </div>
        </div>
      )}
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
});

function DraggableTaskCard({
  task,
  disabled,
  serverNowIso,
  onClick,
  onMoveStatus,
  groupingMode,
  selectedForGroup,
  onSelectForGroup,
  onStartGroup,
}: {
  task: TaskSummary;
  disabled: boolean;
  serverNowIso: string;
  onClick: () => void;
  onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void;
  groupingMode: boolean;
  selectedForGroup: boolean;
  onSelectForGroup: () => void;
  onStartGroup: () => void;
}) {
  const { active } = useDndContext();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled,
    data: { isGroup: task.is_group },
  });
  const groupTargetId = `group-target:${task.id}`;
  const { setNodeRef: setGroupTargetRef, isOver: isGroupTargetOver } = useDroppable({
    id: groupTargetId,
    disabled:
      String(active?.id ?? "") === task.id ||
      active?.data.current?.isGroup === true ||
      (!task.is_group && task.parent_task_id !== null),
  });

  return (
    <div
      ref={setGroupTargetRef}
      className={cn(
        "relative rounded-md transition-all duration-state-change",
        isGroupTargetOver && "ring-2 ring-light-primary dark:ring-dark-primary ring-offset-2 ring-offset-light-surface-container dark:ring-offset-dark-surface-container",
      )}
    >
      <article
        ref={setNodeRef}
        onClick={() => {
          if (groupingMode) {
            if (task.is_group) onClick();
            else onSelectForGroup();
            return;
          }
          onClick();
        }}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            if (groupingMode) {
              if (task.is_group) onClick();
              else onSelectForGroup();
            } else {
              onClick();
            }
          }
        }}
        role="group"
        tabIndex={0}
        aria-label={`${groupingMode ? selectedForGroup ? "Selected for grouping" : "Select for grouping" : "Open task"} ${task.task_key}: ${task.title}`}
        className={cn(
          "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 hover:border-light-primary dark:hover:border-dark-primary cursor-pointer transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary",
          task.is_group && "border-light-primary/35 dark:border-dark-primary/35 bg-light-secondary-container/20 dark:bg-dark-secondary-container/15",
          !disabled && "select-none [-webkit-touch-callout:none]",
          isDragging && "opacity-35 touch-none",
          selectedForGroup && "ring-2 ring-light-primary dark:ring-dark-primary",
        )}
      >
          {!disabled && (
          <div className={cn("hidden md:flex items-center -mt-1 -mr-1 mb-0.5", task.is_group ? "justify-between" : "justify-end")}>
            {task.is_group && (
              <span className="inline-flex items-center gap-1.5 pl-0.5 font-body text-label-sm font-semibold uppercase tracking-wide text-light-primary dark:text-dark-primary">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Supertask
              </span>
            )}
            <button
              ref={setActivatorNodeRef}
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Drag ${task.is_group ? "supertask" : "task"} ${task.task_key}`}
              title={task.is_group ? "Move this supertask and all member tasks to another board column" : "Drag task to a board column or onto another task to group"}
              onClick={(event) => event.stopPropagation()}
              className="inline-flex h-7 w-7 items-center justify-center rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-grab active:cursor-grabbing touch-none"
            >
              <GripVertical className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
        <TaskCardContent task={task} serverNowIso={serverNowIso} />

        {/* Mobile grouping uses an explicit selection action; taps remain available to open details. */}
        {!disabled && !task.is_group && task.parent_task_id === null && (
          <div
            className="md:hidden mt-2.5 pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60"
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={groupingMode ? onSelectForGroup : onStartGroup}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 font-body text-label-md transition-colors",
                selectedForGroup
                  ? "border-light-primary bg-light-secondary-container text-light-on-secondary-container dark:border-dark-primary dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"
                  : "border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary",
              )}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              {selectedForGroup ? "Selected" : groupingMode ? "Select" : "Group"}
            </button>
          </div>
        )}

        {groupingMode && task.is_group && (
          <div
            className="md:hidden mt-2.5 pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60"
            onClick={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onTouchStart={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClick}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1 font-body text-label-md hover:border-light-primary dark:hover:border-dark-primary"
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Add selected task here
            </button>
          </div>
        )}

      {/* Mobile-only 1-tap board switcher chips (desktop remains untouched) */}
      {!disabled && (
        <div
          className="md:hidden mt-2.5 pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex flex-col gap-1.5"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Move to
          </span>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_ORDER.map((s) => {
              const isCurrent = task.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={isCurrent}
                  aria-pressed={isCurrent}
                  onClick={() => onMoveStatus(task.id, s)}
                  className={cn(
                    "px-2.5 py-1 rounded-full font-body text-label-sm border transition-colors duration-state-change",
                    isCurrent
                      ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary/40 dark:border-dark-primary/40 font-semibold cursor-default"
                      : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary hover:text-light-on-surface dark:hover:text-dark-on-surface active:scale-[0.97] cursor-pointer",
                  )}
                >
                  {STATUS_LABELS[s]}
                </button>
              );
            })}
          </div>
        </div>
      )}
      </article>
      {isGroupTargetOver && (
        <div className="pointer-events-none absolute inset-x-1 bottom-1 rounded-sm bg-light-primary/95 dark:bg-dark-primary/95 px-2 py-1 text-center text-label-sm text-white shadow">
          {task.is_group ? "Drop to add to this supertask" : "Drop to create a supertask"}
        </div>
      )}
    </div>
  );
}

function MobileDropDockItem({
  status,
  isCurrent,
}: {
  status: TaskStatus;
  isCurrent: boolean;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: `mobile-drop:${status}` });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "px-2 py-2.5 rounded text-center font-body text-label-sm leading-tight border transition-all duration-state-change flex items-center justify-center min-h-[44px]",
        isOver
          ? "bg-light-primary dark:bg-dark-primary text-white border-light-primary dark:border-dark-primary scale-[1.03] shadow-sm font-semibold"
          : isCurrent
            ? "bg-light-secondary-container/70 dark:bg-dark-secondary-container/70 text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary/40 dark:border-dark-primary/40"
            : "bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant",
      )}
    >
      {STATUS_LABELS[status]}
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  canEditTasks,
  serverNowIso,
  onCardClick,
  onMoveStatus,
  groupingMode,
  selectedGroupTaskIds,
  onSelectGroupTask,
  onStartGroup,
}: {
  status: TaskStatus;
  tasks: TaskSummary[];
  canEditTasks: boolean;
  serverNowIso: string;
  onCardClick: (taskId: string) => void;
  onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void;
  groupingMode: boolean;
  selectedGroupTaskIds: string[];
  onSelectGroupTask: (taskId: string) => void;
  onStartGroup: (taskId: string) => void;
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
              serverNowIso={serverNowIso}
              onClick={() => onCardClick(t.id)}
              onMoveStatus={onMoveStatus}
              groupingMode={groupingMode}
              selectedForGroup={selectedGroupTaskIds.includes(t.id)}
              onSelectForGroup={() => onSelectGroupTask(t.id)}
              onStartGroup={() => onStartGroup(t.id)}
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
  notifications,
  canCreateTask,
  canEditTasks,
  serverNowIso,
}: TasksClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  useRealtimeWorkspace(currentUser.id);

  const [view, setView] = useState<"board" | "calendar">("board");
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [deadlineFilter, setDeadlineFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [groupingMode, setGroupingMode] = useState(false);
  const [selectedGroupTaskIds, setSelectedGroupTaskIds] = useState<string[]>([]);
  const [groupDraftIds, setGroupDraftIds] = useState<string[] | null>(null);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [optimisticStatuses, setOptimisticStatuses] = useState<
    Record<string, { baseStatus: TaskStatus; nextStatus: TaskStatus }>
  >({});
  const recentlyDraggedRef = useRef(false);
  const [newModalOpen, setNewModalOpen] = useState(
    searchParams.get("new") === "1",
  );
  const [calendarMonth, setCalendarMonth] = useState(() => ({
    year: Number(serverNowIso.slice(0, 4)),
    month: Number(serverNowIso.slice(5, 7)) - 1,
  }));

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 8 },
    }),
  );

  const collisionDetection: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    const mobileDockHit = pointerCollisions.find((c) =>
      String(c.id).startsWith("mobile-drop:"),
    );
    if (mobileDockHit) return [mobileDockHit];
    const groupTargetHit = pointerCollisions.find((c) =>
      String(c.id).startsWith("group-target:"),
    );
    if (groupTargetHit) return [groupTargetHit];
    if (pointerCollisions.length > 0) return pointerCollisions;
    return rectIntersection(args);
  };

  const effectiveTasks = useMemo(
    () =>
      tasks.map((t) => {
        const opt = optimisticStatuses[t.id];
        if (!opt || t.status !== opt.baseStatus) return t;
        return { ...t, status: opt.nextStatus };
      }),
    [tasks, optimisticStatuses],
  );

  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of effectiveTasks) {
      for (const g of t.tags) map.set(g.name, g.name);
    }
    return Array.from(map.values()).sort();
  }, [effectiveTasks]);

  const topLevelTasks = useMemo(
    () => effectiveTasks.filter((task) => task.parent_task_id === null),
    [effectiveTasks],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = topLevelTasks.filter((t) => !t.archived);

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.task_key.toLowerCase().includes(q) ||
          t.tags.some((g) => g.name.toLowerCase().includes(q)) ||
          t.assignees.some((a) => a.full_name.toLowerCase().includes(q)) ||
          t.groupMembers.some((member) =>
            member.title.toLowerCase().includes(q) ||
            member.task_key.toLowerCase().includes(q) ||
            member.tags.some((tag) => tag.name.toLowerCase().includes(q)),
          ),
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
        (t) =>
          getDeadlineMeta(t.due_date, t.status, serverNowIso).kind ===
          deadlineFilter,
      );
    }
    if (tagFilter) {
      list = list.filter(
        (t) =>
          t.tags.some((g) => g.name === tagFilter) ||
          t.groupMembers.some((member) =>
            member.tags.some((tag) => tag.name === tagFilter),
          ),
      );
    }

    return [...list].sort((a, b) =>
      (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"),
    );
  }, [
    topLevelTasks,
    searchQuery,
    assigneeFilter,
    statusFilter,
    priorityFilter,
    deadlineFilter,
    tagFilter,
    serverNowIso,
  ]);

  const activeDrawerTask = useMemo(
    () => effectiveTasks.find((t) => t.id === activeTaskId) ?? null,
    [effectiveTasks, activeTaskId],
  );

  const tasksByDate = useMemo(() => {
    const days = new Map<string, TaskSummary[]>();
    if (view === "calendar") {
      for (const task of filteredTasks) {
        if (!task.due_date) continue;
        const list = days.get(task.due_date) ?? [];
        list.push(task);
        days.set(task.due_date, list);
      }
    }
    return days;
  }, [view, filteredTasks]);

  const draggingTask = useMemo(
    () => effectiveTasks.find((t) => t.id === draggingTaskId) ?? null,
    [effectiveTasks, draggingTaskId],
  );

  const moveTaskStatus = async (taskId: string, nextStatus: TaskStatus) => {
    const rawTask = tasks.find((t) => t.id === taskId);
    const currentTask = effectiveTasks.find((t) => t.id === taskId);
    if (!rawTask || !currentTask || currentTask.status === nextStatus) return;

    if (rawTask.is_group) {
      const result = await moveTaskGroupStatusAction({
        group_id: taskId,
        status: nextStatus,
      });
      if (!result.ok) {
        showToast(result.error, { variant: "error" });
        return;
      }
      showToast(`Moved supertask and ${result.data.movedCount} member tasks to ${STATUS_LABELS[nextStatus]}`);
      router.refresh();
      return;
    }

    setOptimisticStatuses((prev) => ({
      ...prev,
      [taskId]: { baseStatus: rawTask.status, nextStatus },
    }));

    const res = await updateTaskAction({ id: taskId, status: nextStatus });
    if (!res.ok) {
      setOptimisticStatuses((prev) => {
        const copy = { ...prev };
        delete copy[taskId];
        return copy;
      });
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Moved ${rawTask.task_key} to ${STATUS_LABELS[nextStatus]}`);
    router.refresh();
  };

  const startGrouping = (taskId: string) => {
    setGroupingMode(true);
    setSelectedGroupTaskIds([taskId]);
  };

  const toggleGroupSelection = (taskId: string) => {
    setSelectedGroupTaskIds((selected) =>
      selected.includes(taskId)
        ? selected.filter((id) => id !== taskId)
        : [...selected, taskId],
    );
  };

  const cancelGrouping = () => {
    setGroupingMode(false);
    setSelectedGroupTaskIds([]);
  };

  const createSelectedGroup = () => {
    if (selectedGroupTaskIds.length < 2) return;
    setGroupDraftIds(selectedGroupTaskIds);
    setGroupingMode(false);
  };

  const handleCreateGroup = async (title: string, description: string) => {
    if (!groupDraftIds) return;
    const result = await createTaskGroupAction({
      title,
      description,
      task_ids: groupDraftIds,
    });
    if (!result.ok) {
      showToast(result.error, { variant: "error" });
      return;
    }

    showToast("Supertask created");
    setGroupDraftIds(null);
    setSelectedGroupTaskIds([]);
    setGroupingMode(false);
    setActiveTaskId(result.data.id);
    router.refresh();
  };

  const addSelectedTaskToGroup = async (groupId: string) => {
    if (selectedGroupTaskIds.length !== 1) {
      showToast("Select one task to add to this supertask", { variant: "error" });
      return;
    }
    const taskId = selectedGroupTaskIds[0];
    const result = await addTaskGroupMemberAction({
      group_id: groupId,
      task_id: taskId,
    });
    if (!result.ok) {
      showToast(result.error, { variant: "error" });
      return;
    }
    showToast("Task added to supertask");
    cancelGrouping();
    router.refresh();
  };

  const markRecentlyDragged = () => {
    recentlyDraggedRef.current = true;
    window.setTimeout(() => {
      recentlyDraggedRef.current = false;
    }, 250);
  };

  const handleDragStart = (e: DragStartEvent) => {
    setDraggingTaskId(String(e.active.id));
  };

  const handleDragCancel = () => {
    setDraggingTaskId(null);
    markRecentlyDragged();
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    setDraggingTaskId(null);
    markRecentlyDragged();
    const { active, over } = e;
    if (!over) return;
    const taskId = String(active.id);
    const rawOverId = String(over.id);
    if (rawOverId.startsWith("group-target:")) {
      const targetId = rawOverId.slice("group-target:".length);
      if (taskId === targetId) return;
      const sourceTask = effectiveTasks.find((task) => task.id === taskId);
      const targetTask = effectiveTasks.find((task) => task.id === targetId);
      if (!sourceTask || !targetTask || sourceTask.is_group || sourceTask.parent_task_id) return;

      if (targetTask.is_group) {
        const result = await addTaskGroupMemberAction({
          group_id: targetTask.id,
          task_id: sourceTask.id,
        });
        if (!result.ok) showToast(result.error, { variant: "error" });
        else {
          showToast(`Added ${sourceTask.task_key} to supertask`);
          router.refresh();
        }
      } else if (!targetTask.parent_task_id) {
        setGroupDraftIds([sourceTask.id, targetTask.id]);
      }
      return;
    }
    const nextStatus = (
      rawOverId.startsWith("mobile-drop:")
        ? rawOverId.replace("mobile-drop:", "")
        : rawOverId
    ) as TaskStatus;
    if (!STATUS_ORDER.includes(nextStatus)) return;

    await moveTaskStatus(taskId, nextStatus);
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
  const todayStr = serverNowIso.slice(0, 10);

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
            Showing {filteredTasks.filter((task) => !task.is_group).length} tasks
            {filteredTasks.some((task) => task.is_group) && ` and ${filteredTasks.filter((task) => task.is_group).length} supertasks`}
            {" "}across 5 workflow stages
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
            onClick={() => {
              cancelGrouping();
              setView("calendar");
            }}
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

      {/* Filter Bar */}
      <Card className="p-3 sm:px-4 sm:py-3 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <ListFilter className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="font-body text-label-md font-medium">Filters</span>
          </div>
          {(assigneeFilter ||
            statusFilter ||
            priorityFilter ||
            deadlineFilter ||
            tagFilter) && (
            <button
              type="button"
              onClick={() => {
                setAssigneeFilter("");
                setStatusFilter("");
                setPriorityFilter("");
                setDeadlineFilter("");
                setTagFilter("");
              }}
              className="lg:hidden font-body text-label-sm text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap lg:items-center gap-2.5 flex-1">
          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="w-full lg:w-auto min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 lg:py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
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
            className="w-full lg:w-auto min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 lg:py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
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
            className="w-full lg:w-auto min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 lg:py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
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
            className="w-full lg:w-auto min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 lg:py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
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
              className="col-span-2 sm:col-span-1 w-full lg:w-auto min-w-0 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 lg:py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="">All tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  #{t}
                </option>
              ))}
            </select>
          )}
        </div>

        {(assigneeFilter ||
          statusFilter ||
          priorityFilter ||
          deadlineFilter ||
          tagFilter) && (
          <button
            type="button"
            onClick={() => {
              setAssigneeFilter("");
              setStatusFilter("");
              setPriorityFilter("");
              setDeadlineFilter("");
              setTagFilter("");
            }}
            className="hidden lg:inline-flex font-body text-label-md text-light-primary dark:text-dark-primary hover:underline shrink-0 cursor-pointer"
          >
            Reset
          </button>
        )}
      </Card>

      {/* Views */}
      {view === "board" ? (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragCancel={handleDragCancel}
          onDragEnd={handleDragEnd}
        >
          {groupingMode && (
            <Card className="sticky top-2 z-30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-light-primary dark:border-dark-primary shadow-md">
              <div>
                <p className="font-body text-label-lg font-semibold">Choose tasks to group</p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tap at least two tasks. Their existing details and history will be kept.
                </p>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <span className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {selectedGroupTaskIds.length} selected
                </span>
                <Button variant="ghost" onClick={cancelGrouping}>Cancel</Button>
                <Button onClick={createSelectedGroup} disabled={selectedGroupTaskIds.length < 2}>
                  Create group
                </Button>
              </div>
            </Card>
          )}
          <section
            aria-label="Kanban board"
            className={cn(
              "flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:overflow-visible md:gap-4 xl:grid-cols-5",
              !draggingTaskId && "snap-x snap-proximity",
            )}
          >
            {STATUS_ORDER.map((status) => (
              <div
                key={status}
                className="w-[80vw] max-w-[320px] shrink-0 snap-start md:w-auto md:max-w-none md:shrink"
              >
                <KanbanColumn
                  status={status}
                  tasks={filteredTasks.filter((t) => t.status === status)}
                  canEditTasks={canEditTasks}
                  serverNowIso={serverNowIso}
                  groupingMode={groupingMode}
                  selectedGroupTaskIds={selectedGroupTaskIds}
                  onSelectGroupTask={toggleGroupSelection}
                  onStartGroup={startGrouping}
                  onCardClick={(id) => {
                    if (groupingMode) {
                      const selectedTask = effectiveTasks.find((task) => task.id === id);
                      if (selectedTask?.is_group) void addSelectedTaskToGroup(id);
                      return;
                    }
                    if (!recentlyDraggedRef.current) setActiveTaskId(id);
                  }}
                  onMoveStatus={(taskId, nextStatus) =>
                    void moveTaskStatus(taskId, nextStatus)
                  }
                />
              </div>
            ))}
          </section>

          {/* Mobile-only floating drop dock while dragging a card */}
          {draggingTask && (
            <div className="md:hidden fixed bottom-[74px] inset-x-3 z-40 rounded-lg bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border border-light-outline-variant dark:border-dark-outline-variant shadow-[var(--cadence-shadow-overlay)] p-2.5 flex flex-col gap-2">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                Drop onto a board to move{" "}
                <span className="font-mono font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {draggingTask.task_key}
                </span>
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {STATUS_ORDER.map((status) => (
                  <MobileDropDockItem
                    key={status}
                    status={status}
                    isCurrent={draggingTask.status === status}
                  />
                ))}
              </div>
            </div>
          )}

          <DragOverlay dropAnimation={null}>
            {draggingTask && (
              <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary rounded-md p-3.5 shadow-lg scale-[1.02]">
                <TaskCardContent task={draggingTask} serverNowIso={serverNowIso} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      ) : (
        <Card className="p-3 sm:p-5">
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

          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className="text-center font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="min-h-[72px] sm:min-h-[96px] p-1.5 sm:p-2 bg-light-surface-container-low/50 dark:bg-dark-surface-container/40 rounded border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
              />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const dateStr = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const dayTasks = tasksByDate.get(dateStr) ?? [];
              const isToday = dateStr === todayStr;

              return (
                <div
                  key={dateStr}
                  className={cn(
                    "min-h-[72px] sm:min-h-[96px] p-1.5 sm:p-2 rounded border flex flex-col gap-1",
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
                    const meta = getDeadlineMeta(t.due_date, t.status, serverNowIso);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTaskId(t.id)}
                        className={cn(
                          "text-left px-1 sm:px-1.5 py-0.5 rounded-sm text-[10px] sm:text-label-md truncate cursor-pointer",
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

      {groupDraftIds && (
        <TaskGroupModal
          tasks={groupDraftIds
            .map((id) => effectiveTasks.find((task) => task.id === id))
            .filter((task): task is TaskSummary => Boolean(task))}
          onClose={() => {
            setGroupDraftIds(null);
            setSelectedGroupTaskIds([]);
          }}
          onSubmit={handleCreateGroup}
        />
      )}

      <TaskOverlays
        selectedTask={activeDrawerTask}
        onCloseTask={() => setActiveTaskId(null)}
        creating={newModalOpen}
        onCloseCreate={() => setNewModalOpen(false)}
        tasks={tasks}
        projects={projects}
        users={users}
        currentUserId={currentUser.id}
        canEdit={canEditTasks}
        serverNowIso={serverNowIso}
      />
    </AppShell>
  );
}
