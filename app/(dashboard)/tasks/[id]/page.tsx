import { Suspense } from "react";
import { notFound } from "next/navigation";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getEventLogsForTask,
  getProfiles,
  getTaskById,
  getTaskNavigationItems,
} from "@/lib/queries";
import { TaskDetailPageClient } from "@/components/tasks/TaskDetailPageClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function TaskDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [task, allTasks, users, linkedEvents] = await Promise.all([
    getTaskById(id),
    getTaskNavigationItems(),
    getProfiles(),
    getEventLogsForTask(id),
  ]);

  if (!task) notFound();
  const serverNowIso = new Date().toISOString();

  return (
    <TaskDetailPageClient
      currentUser={ctx.profile}
      task={task}
      allTasks={allTasks}
      users={users}
      notifications={notifications}
      linkedEvents={linkedEvents}
      canEdit={ctx.roleSlug !== "viewer"}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      serverNowIso={serverNowIso}
    />
  );
}

export default function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1280px] mx-auto"><DashboardSkeleton /></div>}>
      <TaskDetailContent params={params} />
    </Suspense>
  );
}
