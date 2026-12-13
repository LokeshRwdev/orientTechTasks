import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getProfiles,
  getProjects,
  getResponsibilities,
  getTasks,
} from "@/lib/queries";
import { TasksClient } from "@/components/tasks/TasksClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function TasksContent() {
  const ctx = await requireAuth();
  const [tasks, users, projects, responsibilities, notifications] = await Promise.all([
    getTasks(false),
    getProfiles(),
    getProjects(),
    getResponsibilities(),
    getNotifications(ctx.userId),
  ]);

  const serverNowIso = new Date().toISOString();

  return (
    <TasksClient
      currentUser={ctx.profile}
      tasks={tasks}
      users={users}
      projects={projects}
      responsibilities={responsibilities}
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
