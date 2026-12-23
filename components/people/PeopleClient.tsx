"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { GripVertical, Pencil, UserPlus, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import { MemberModal } from "@/components/people/MemberModal";
import { PersonProfileDrawer } from "@/components/people/PersonProfileDrawer";
import { toggleAssigneeAction } from "@/actions/tasks";
import { toggleMemberStatusAction } from "@/actions/people";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import { useRealtimeWorkspace } from "@/lib/hooks/useRealtimeWorkspace";
import { daysDiffFromToday } from "@/lib/dates";
import { cn, getInitials, getRoleBadgeClass } from "@/lib/utils";
import type {
  NotificationRecord,
  ProfileRecord,
  ResponsibilityRecord,
  RoleRecord,
  TaskSummary,
} from "@/types/cadence";

interface PeopleClientProps {
  currentUser: ProfileRecord;
  profiles: ProfileRecord[];
  roles: Pick<RoleRecord, "id" | "name" | "slug">[];
  tasks: TaskSummary[];
  responsibilities: ResponsibilityRecord[];
  notifications: Promise<NotificationRecord[]>;
  canManageUsers: boolean;
  canManageDuties: boolean;
  isAdmin: boolean;
  canCreateTask: boolean;
  serverNowIso: string;
}

function DraggableQuickTaskChip({ task }: { task: TaskSummary }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `quick-task:${task.id}`,
      data: { task },
    });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-label-md cursor-grab active:cursor-grabbing select-none",
        isDragging && "opacity-80 shadow-md z-50",
      )}
    >
      <GripVertical
        className="w-3.5 h-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant"
        aria-hidden="true"
      />
      <span className="font-mono text-mono-sm">{task.task_key}</span>
      <span className="max-w-[160px] truncate">{task.title}</span>
    </div>
  );
}

function DroppablePersonCard({
  user,
  activeCount,
  completedCount,
  overdueCount,
  canManageUsers,
  isSelf,
  onClick,
  onEdit,
  onToggleStatus,
}: {
  user: ProfileRecord;
  activeCount: number;
  completedCount: number;
  overdueCount: number;
  canManageUsers: boolean;
  isSelf: boolean;
  onClick: () => void;
  onEdit: () => void;
  onToggleStatus: () => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `person:${user.id}`,
    data: { user },
  });

  const cap = user.capacity_limit || 5;
  const isOverloaded = activeCount >= cap;
  const pct = Math.min(100, Math.round((activeCount / cap) * 100));
  const barColor = isOverloaded
    ? "bg-danger"
    : activeCount >= Math.max(1, cap - 1)
      ? "bg-warning"
      : "bg-light-primary dark:bg-dark-primary";

  return (
    <div ref={setNodeRef} className="h-full">
      <Card
        interactive
        onClick={onClick}
        className={cn(
          "group h-full overflow-hidden flex flex-col",
          isOver &&
            "ring-2 ring-light-primary dark:ring-dark-primary border-light-primary dark:border-dark-primary",
        )}
      >
        {/* Prominent Portrait Profile Picture Header */}
        <div className="relative h-36 sm:h-44 w-full overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center shrink-0">
          {user.avatar_url ? (
            <Image
              src={user.avatar_url}
              alt={user.full_name}
              fill
              sizes="(max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
              unoptimized
              className="object-cover object-[center_20%] transition-transform duration-surface-enter group-hover:scale-[1.03]"
            />
          ) : (
            <span
              aria-label={user.full_name}
              className="w-16 h-16 sm:w-24 sm:h-24 rounded-full inline-flex items-center justify-center font-headline text-headline-lg sm:text-display-lg-mobile bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant select-none"
            >
              {getInitials(user.full_name)}
            </span>
          )}
          <span
            className={cn(
              "absolute top-2 right-2 sm:top-3 sm:right-3 px-2 py-0.5 sm:px-2.5 rounded-full font-body text-label-sm sm:text-label-md shadow-sm border border-light-outline-variant/60 dark:border-dark-outline-variant/60",
              getRoleBadgeClass(user.role?.slug),
            )}
          >
            {user.role?.name ?? "Member"}
          </span>
        </div>

        {/* Card Body */}
        <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0">
            <h2 className="font-headline text-title-md sm:text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
              {user.full_name}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {user.department || "General"}
            </p>
          </div>

          <div className="flex flex-col gap-1 sm:gap-1.5">
            <div className="flex items-center justify-between gap-1 text-label-sm sm:text-label-md">
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Workload
              </span>
              <span
                className={cn(
                  "font-mono text-label-sm sm:text-mono-sm tabular-nums whitespace-nowrap",
                  isOverloaded && "text-danger font-semibold",
                )}
              >
                {activeCount}/{cap} active
              </span>
            </div>
            <div className="w-full h-1.5 sm:h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className={cn("h-full rounded-full", barColor)}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 pt-2 sm:pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant text-label-sm sm:text-label-md">
            <span
              className={cn(
                "inline-flex items-center gap-1 sm:gap-1.5",
                user.status === "active"
                  ? "text-success"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant",
              )}
            >
              <span
                className={cn(
                  "w-1.5 h-1.5 rounded-full shrink-0",
                  user.status === "active" ? "bg-success" : "bg-light-outline",
                )}
              />
              <span className="capitalize">{user.status}</span>
            </span>
            {overdueCount > 0 ? (
              <Badge className="bg-danger-container text-on-danger-container">
                {overdueCount} overdue
              </Badge>
            ) : (
              <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                {completedCount} done
              </span>
            )}
          </div>

          {canManageUsers && (
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-t border-light-outline-variant dark:border-dark-outline-variant pt-2.5 sm:pt-3">
              <Button
                size="sm"
                variant="secondary"
                className="px-2.5 sm:px-3"
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit();
                }}
                aria-label={`Edit ${user.full_name}`}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                Edit
              </Button>
              {!isSelf && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="px-2 sm:px-3"
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleStatus();
                  }}
                >
                  {user.status === "active" ? "Deactivate" : "Reactivate"}
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

export function PeopleClient({
  currentUser,
  profiles,
  roles,
  tasks,
  responsibilities,
  notifications,
  canManageUsers,
  canManageDuties,
  isAdmin,
  canCreateTask,
  serverNowIso,
}: PeopleClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  useRealtimeWorkspace(currentUser.id);

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<ProfileRecord | null>(
    null,
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((u) => {
      if (q) {
        const hay =
          `${u.full_name} ${u.email} ${u.department ?? ""} ${u.role?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (roleFilter && u.role?.name !== roleFilter) return false;
      if (statusFilter && u.status !== statusFilter) return false;
      return true;
    });
  }, [profiles, searchQuery, roleFilter, statusFilter]);

  const statsMap = useMemo(() => {
    const map = new Map<
      string,
      { active: number; completed: number; overdue: number }
    >();
    for (const u of profiles) {
      map.set(u.id, { active: 0, completed: 0, overdue: 0 });
    }
    for (const t of tasks) {
      if (t.archived) continue;
      const diff = daysDiffFromToday(t.due_date, serverNowIso);
      if (t.is_group) continue;
      const isOverdue = t.status !== "done" && diff !== null && diff < 0;
      for (const a of t.assignees) {
        const cur = map.get(a.id);
        if (!cur) continue;
        if (t.status === "done") cur.completed += 1;
        else {
          cur.active += 1;
          if (isOverdue) cur.overdue += 1;
        }
      }
    }
    return map;
  }, [profiles, tasks, serverNowIso]);

  const quickAssignTasks = useMemo(() => {
    return tasks.filter((t) => !t.archived && !t.is_group && t.status !== "done").slice(0, 3);
  }, [tasks]);

  const activeDrawerMember = useMemo(
    () => profiles.find((p) => p.id === drawerUserId) ?? null,
    [profiles, drawerUserId],
  );

  const managers = useMemo(
    () =>
      profiles.filter(
        (p) =>
          p.role?.slug === "admin" ||
          p.role?.slug === "manager" ||
          p.role?.slug === "team_lead",
      ),
    [profiles],
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeStr = String(active.id);
    const overStr = String(over.id);
    if (!activeStr.startsWith("quick-task:") || !overStr.startsWith("person:"))
      return;

    const taskId = activeStr.replace("quick-task:", "");
    const userId = overStr.replace("person:", "");
    const task = tasks.find((t) => t.id === taskId);
    const person = profiles.find((p) => p.id === userId);
    if (!task || !person) return;

    if (task.assignees.some((a) => a.id === userId)) {
      showToast(`${person.full_name} is already assigned to ${task.task_key}`);
      return;
    }

    const res = await toggleAssigneeAction({
      task_id: taskId,
      user_id: userId,
    });
    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }
    showToast(`Assigned ${task.task_key} to ${person.full_name}`);
    router.refresh();
  };

  const handleToggleMemberStatus = async (member: ProfileRecord) => {
    const nextStatus = member.status === "active" ? "inactive" : "active";
    const result = await toggleMemberStatusAction(member.id, nextStatus);
    if (!result.ok) {
      showToast(result.error, { variant: "error" });
      return;
    }
    showToast(`${member.full_name} marked ${nextStatus}`);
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
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      canCreateTask={canCreateTask}
    >
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            People &amp; Team
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Showing {filteredUsers.length} of {profiles.length} team members ·
            Drag a task onto any person to assign
          </p>
          {!canManageUsers && (
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Member onboarding and management require Admin or Manager access.
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto">
          <Button
            disabled={!canManageUsers}
            title={
              canManageUsers
                ? undefined
                : "Admin or Manager access is required to add a team member."
            }
            onClick={() => {
              setEditingMember(null);
              setMemberModalOpen(true);
            }}
          >
            <UserPlus
              className="w-[18px] h-[18px] text-light-on-surface"
              aria-hidden="true"
              style={{
                color: "white",
              }}
            />
            <span
              style={{
                color: "white",
              }}
            >
              Add member
            </span>
          </Button>
        </div>
      </div>

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        {/* Filters + Drag-to-Assign Strip */}
        <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="">All roles</option>
              {roles.map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by member status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 text-body-sm text-light-on-surface dark:text-dark-on-surface"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {canCreateTask && quickAssignTasks.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Drag onto a person to assign:
              </span>
              {quickAssignTasks.map((t) => (
                <DraggableQuickTaskChip key={t.id} task={t} />
              ))}
            </div>
          )}
        </Card>

        {/* Team Grid */}
        {filteredUsers.length === 0 ? (
          <EmptyState
            icon={<Users className="w-5 h-5" aria-hidden="true" />}
            title="No matching team members"
            description="Adjust your search query or role/status filters to see team members."
          />
        ) : (
          <section
            aria-label="Team members grid"
            className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch"
          >
            {filteredUsers.map((u) => {
              const s = statsMap.get(u.id) ?? {
                active: 0,
                completed: 0,
                overdue: 0,
              };
              return (
                <DroppablePersonCard
                  key={u.id}
                  user={u}
                  activeCount={s.active}
                  completedCount={s.completed}
                  overdueCount={s.overdue}
                  canManageUsers={canManageUsers}
                  isSelf={u.id === currentUser.id}
                  onClick={() => setDrawerUserId(u.id)}
                  onEdit={() => {
                    setEditingMember(u);
                    setMemberModalOpen(true);
                  }}
                  onToggleStatus={() => void handleToggleMemberStatus(u)}
                />
              );
            })}
          </section>
        )}
      </DndContext>

      <PersonProfileDrawer
        member={activeDrawerMember}
        tasks={tasks}
        responsibilities={responsibilities}
        canManageUsers={canManageUsers}
        canManageDuties={canManageDuties}
        isAdmin={isAdmin}
        currentUserId={currentUser.id}
        serverNowIso={serverNowIso}
        onClose={() => setDrawerUserId(null)}
        onEdit={(m) => {
          setEditingMember(m);
          setMemberModalOpen(true);
        }}
        onRefresh={() => router.refresh()}
      />

      <MemberModal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        editingMember={editingMember}
        roles={roles}
        managers={managers}
        defaultTodayStr={serverNowIso.slice(0, 10)}
        onSaved={() => router.refresh()}
      />
    </AppShell>
  );
}
