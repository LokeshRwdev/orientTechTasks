import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getProfiles,
  getProjects,
  getTaskSummaries,
} from "@/lib/queries";
import { TasksClient } from "@/components/tasks/TasksClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function TasksContent() {
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [tasks, users, projects] = await Promise.all([
    getTaskSummaries({ withTags: true }),
    getProfiles(),
    getProjects(),
  ]);

  const serverNowIso = new Date().toISOString();

  return (
    <TasksClient
      currentUser={ctx.profile}
      tasks={tasks}
      users={users}
      projects={projects}
      notifications={notifications}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      canEditTasks={ctx.roleSlug !== "viewer"}
      serverNowIso={serverNowIso}
    />
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1440px] mx-auto"><DashboardSkeleton /></div>}>
      <TasksContent />
    </Suspense>
  );
}
