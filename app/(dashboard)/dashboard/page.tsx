import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getProfiles,
  getProjects,
  getResponsibilities,
  getTasks,
  getWorkspaceSettings,
} from "@/lib/queries";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function DashboardContent() {
  const ctx = await requireAuth();
  const [tasks, users, projects, responsibilities, notifications, settings] =
    await Promise.all([
      getTasks(false),
      getProfiles(),
      getProjects(),
      getResponsibilities(),
      getNotifications(ctx.userId),
      getWorkspaceSettings(),
    ]);

  const serverNowIso = new Date().toISOString();

  return (
    <DashboardClient
      currentUser={ctx.profile}
      tasks={tasks}
      users={users}
      projects={projects}
      responsibilities={responsibilities}
      notifications={notifications}
      defaultCapacity={settings?.default_capacity ?? 5}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      canEditTasks={ctx.roleSlug !== "viewer"}
      serverNowIso={serverNowIso}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1440px] mx-auto"><DashboardSkeleton /></div>}>
      <DashboardContent />
    </Suspense>
  );
}
