"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  CheckCircle2,
  Clock,
  Kanban,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { NewTaskModal } from "@/components/tasks/NewTaskModal";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useRealtimeWorkspace } from "@/lib/hooks/useRealtimeWorkspace";
import {
  daysDiffFromToday,
  formatRelativeTime,
  getDeadlineMeta,
  getRunningText,
} from "@/lib/dates";
import { cn, STATUS_LABELS } from "@/lib/utils";
import type {
  NotificationRecord,
  ProfileRecord,
  ProjectRecord,
  ResponsibilityRecord,
  TaskRecord,
} from "@/types/cadence";
import type { TaskStatus } from "@/types/database";

interface DashboardClientProps {
  currentUser: ProfileRecord;
  tasks: TaskRecord[];
  users: ProfileRecord[];
  projects: ProjectRecord[];
  responsibilities: ResponsibilityRecord[];
  notifications: NotificationRecord[];
  defaultCapacity: number;
  canCreateTask: boolean;
  canEditTasks: boolean;
  serverNowIso: string;
}

const STATUS_BAR_STYLES: Array<{
  status: TaskStatus;
  barClass: string;
  hex: string;
}> = [
  {
    status: "todo",
    barClass: "bg-light-outline dark:bg-dark-outline",
    hex: "#77777A",
  },
  { status: "in_progress", barClass: "bg-info", hex: "#0F766E" },
  { status: "in_review", barClass: "bg-warning", hex: "#B45309" },
  { status: "blocked", barClass: "bg-danger", hex: "#B91C1C" },
  { status: "done", barClass: "bg-success", hex: "#15803D" },
];

export function DashboardClient({
  currentUser,
  tasks,
  users,
  projects,
  responsibilities,
  notifications,
  defaultCapacity,
  canCreateTask,
  canEditTasks,
  serverNowIso,
}: DashboardClientProps) {
  const router = useRouter();
  useRealtimeWorkspace(currentUser.id);
  const serverNowMs = Date.parse(serverNowIso);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [chartView, setChartView] = useState<"bars" | "recharts">("bars");

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.archived && !t.is_group),
    [tasks],
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeTasks;
    return activeTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.task_key.toLowerCase().includes(q) ||
        t.tags.some((g) => g.name.toLowerCase().includes(q)) ||
        t.assignees.some((a) => a.full_name.toLowerCase().includes(q)),
    );
  }, [activeTasks, searchQuery]);

  const kpis = useMemo(() => {
    let inProgress = 0;
    let dueThisWeek = 0;
    let overdue = 0;
    let done = 0;

    for (const t of activeTasks) {
      if (t.status === "in_progress") inProgress++;
      if (t.status === "done") {
        done++;
      } else {
        const diff = daysDiffFromToday(t.due_date, serverNowIso);
        if (diff !== null) {
          if (diff < 0) overdue++;
          else if (diff <= 7) dueThisWeek++;
        }
      }
    }

    const completionPct = activeTasks.length
      ? Math.round((done / activeTasks.length) * 100)
      : 0;

    return {
      total: activeTasks.length,
      inProgress,
      dueThisWeek,
      overdue,
      done,
      completionPct,
    };
  }, [activeTasks, serverNowIso]);

  const statusDistribution = useMemo(() => {
    return STATUS_BAR_STYLES.map((item) => {
      const count = activeTasks.filter((t) => t.status === item.status).length;
      const pct = activeTasks.length
        ? Math.round((count / activeTasks.length) * 100)
        : 0;
      return {
        ...item,
        label: STATUS_LABELS[item.status],
        count,
        pct,
      };
    });
  }, [activeTasks]);

  const workloadData = useMemo(() => {
    let overloadedCount = 0;
    const rows = users.map((u) => {
      const assignedActive = activeTasks.filter(
        (t) => t.status !== "done" && t.assignees.some((a) => a.id === u.id),
      ).length;
      const cap = u.capacity_limit || defaultCapacity || 5;
      const isOverloaded = assignedActive >= cap;
      if (isOverloaded) overloadedCount++;
      const barPct = Math.min(100, Math.round((assignedActive / cap) * 100));
      const barColor = isOverloaded
        ? "bg-danger"
        : assignedActive >= Math.max(1, cap - 1)
          ? "bg-warning"
          : "bg-light-primary dark:bg-dark-primary";
      return { user: u, assignedActive, cap, isOverloaded, barPct, barColor };
    });
    return { rows, overloadedCount };
  }, [users, activeTasks, defaultCapacity]);

  const upcomingDeadlines = useMemo(() => {
    return filteredTasks
      .filter((t) => t.status !== "done")
      .sort((a, b) =>
        (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"),
      )
      .slice(0, 6);
  }, [filteredTasks]);

  const recentActivity = useMemo(() => {
    const entries = activeTasks.flatMap((t) =>
      t.activity_logs.map((log) => ({
        ...log,
        task_key: t.task_key,
        task_title: t.title,
      })),
    );
    entries.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return entries.slice(0, 6);
  }, [activeTasks]);

  const activeDrawerTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? null,
    [tasks, activeTaskId],
  );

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
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Operations overview
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Active deliverables across Engineering, Design, Security, and People
            Ops.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
          >
            <Kanban className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>Open task board</span>
          </Link>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <section
        aria-label="Task summary metrics"
        className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 items-stretch"
      >
        <Card className="h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Total tasks
            </h2>
            <Archive
              className="w-[18px] h-[18px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            />
          </header>
          <p className="font-headline text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {kpis.total}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Active workspace
          </p>
        </Card>

        <Card className="h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              In progress
            </h2>
            <Clock className="w-[18px] h-[18px] text-info" aria-hidden="true" />
          </header>
          <p className="font-headline text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {kpis.inProgress}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Actively being worked
          </p>
        </Card>

        <Card className="h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Due this week
            </h2>
            <CalendarClock
              className="w-[18px] h-[18px] text-warning"
              aria-hidden="true"
            />
          </header>
          <p className="font-headline text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {kpis.dueThisWeek}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Next 7 days
          </p>
        </Card>

        <Card className="h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Overdue
            </h2>
            <AlertTriangle
              className="w-[18px] h-[18px] text-danger"
              aria-hidden="true"
            />
          </header>
          <p className="font-headline text-display-lg text-danger tabular-nums">
            {kpis.overdue}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Needs immediate review
          </p>
        </Card>

        <Card className="h-full p-4 sm:p-5 flex flex-col justify-between gap-2">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Completed
            </h2>
            <CheckCircle2
              className="w-[18px] h-[18px] text-success"
              aria-hidden="true"
            />
          </header>
          <p className="font-headline text-display-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
            {kpis.done}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Shipped this cycle
          </p>
        </Card>
      </section>

      {/* Middle Analytical Row: Tasks by Status + Team Workload Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-5 p-4 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Tasks by status
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Live distribution across all 5 workflow stages
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setChartView((v) => (v === "bars" ? "recharts" : "bars"))
                }
                className="px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container cursor-pointer"
              >
                {chartView === "bars" ? "Chart" : "List"}
              </button>
              <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm tabular-nums whitespace-nowrap">
                {kpis.completionPct}% done
              </span>
            </div>
          </div>

          {chartView === "bars" ? (
            <div className="flex flex-col gap-3.5">
              {statusDistribution.map((s) => (
                <div key={s.status} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {s.label}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {s.count} ({s.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                    <div
                      className={cn("h-full rounded-full", s.barClass)}
                      style={{ width: `${s.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusDistribution}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                >
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={84}
                    tick={{ fontSize: 12, fill: "currentColor" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} tasks`, "Count"]}
                    contentStyle={{
                      borderRadius: "8px",
                      border: "1px solid var(--cadence-outline-variant)",
                      backgroundColor:
                        "var(--cadence-surface-container-lowest)",
                      color: "var(--cadence-on-surface)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16}>
                    {statusDistribution.map((entry) => (
                      <Cell key={entry.status} fill={entry.hex} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Team Workload Overview */}
        <Card className="lg:col-span-7 p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Team workload
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Active tasks per person (capacity limit: {defaultCapacity}{" "}
                tasks)
              </p>
            </div>
            <Badge
              className={
                workloadData.overloadedCount > 0
                  ? "bg-danger-container text-on-danger-container"
                  : "bg-success-container text-on-success-container"
              }
              dotClass={
                workloadData.overloadedCount > 0 ? "bg-danger" : "bg-success"
              }
            >
              {workloadData.overloadedCount} overloaded
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workloadData.rows.slice(0, 8).map((row) => (
              <Link
                key={row.user.id}
                href={`/people/${row.user.id}`}
                className="p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex flex-col gap-2 transition-colors duration-state-change"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      src={row.user.avatar_url}
                      name={row.user.full_name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {row.user.full_name}
                      </p>
                      <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {row.user.role?.name ?? "Member"} ·{" "}
                        {row.user.department || "General"}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "font-mono text-mono-sm tabular-nums",
                      row.isOverloaded
                        ? "text-danger font-semibold"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant",
                    )}
                  >
                    {row.assignedActive}/{row.cap}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                  <div
                    className={cn("h-full rounded-full", row.barColor)}
                    style={{ width: `${row.barPct}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </section>

      {/* Bottom Row: Upcoming & Overdue Deadlines + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-7 p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Upcoming &amp; overdue deadlines
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Click any task to inspect subtasks, log time, or reassign
              </p>
            </div>
            <Link
              href="/tasks"
              className="font-body text-label-lg text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap shrink-0"
            >
              View all
            </Link>
          </div>

          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {upcomingDeadlines.length === 0 ? (
              <p className="py-6 text-center text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No matching tasks found.
              </p>
            ) : (
              upcomingDeadlines.map((t) => {
                const meta = getDeadlineMeta(t.due_date, t.status, serverNowIso);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTaskId(t.id)}
                    className="w-full text-left py-3.5 px-2 -mx-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-center justify-between gap-4 transition-colors duration-state-change cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {t.task_key}
                        </span>
                        <span className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {t.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span>
                          {getRunningText(t.start_date, t.created_at, serverNowIso)}
                        </span>
                        <span>·</span>
                        <span>{t.project?.name ?? "General"}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="hidden sm:flex items-center w-20 gap-1.5">
                        <div className="flex-1 h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                          <div
                            className="h-full rounded-full bg-light-primary dark:bg-dark-primary"
                            style={{ width: `${t.progress}%` }}
                          />
                        </div>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {t.progress}%
                        </span>
                      </div>
                      <Badge
                        className={meta.badgeClass}
                        dotClass={meta.dotClass}
                      >
                        {meta.label}
                      </Badge>
                      <div className="flex items-center">
                        {t.assignees.slice(0, 3).map((u) => (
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
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-4 sm:p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Recent activity
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Latest status updates, comments, and assignments
            </p>
          </div>
          <div className="flex flex-col gap-4">
            {recentActivity.length === 0 ? (
              <p className="py-4 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No recent activity logged yet.
              </p>
            ) : (
              recentActivity.map((a) => (
                <Link
                  key={a.id}
                  href={`/tasks/${a.task_id}`}
                  className="flex items-start gap-3 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container p-1.5 -m-1.5 rounded transition-colors duration-state-change"
                >
                  <Avatar
                    src={a.actor?.avatar_url}
                    name={a.actor?.full_name ?? "OTgrip Tasks"}
                    size="sm"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      <span className="font-semibold">
                        {a.actor?.full_name ?? "System"}
                      </span>{" "}
                      {a.action} on{" "}
                      <span className="font-mono text-mono-sm">
                        {a.task_key}
                      </span>
                      {a.to_value ? ` (${a.to_value})` : ""}
                    </p>
                    <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {formatRelativeTime(a.created_at, serverNowMs)}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>
      </section>

      <TaskDetailDrawer
        task={activeDrawerTask}
        users={users}
        currentUserId={currentUser.id}
        canEdit={canEditTasks}
        serverNowIso={serverNowIso}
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
