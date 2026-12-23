import { Suspense } from "react";
import { canCreateOrAssignTasks, canManageDuties, canManageUsers, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getProfiles,
  getResponsibilities,
  getRoleOptions,
  getTaskSummaries,
} from "@/lib/queries";
import { PeopleClient } from "@/components/people/PeopleClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function PeopleContent() {
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [profiles, roles, tasks, responsibilities] = await Promise.all([
    getProfiles(),
    getRoleOptions(),
    getTaskSummaries(),
    getResponsibilities(),
  ]);

  const serverNowIso = new Date().toISOString();

  return (
    <PeopleClient
      currentUser={ctx.profile}
      profiles={profiles}
      roles={roles}
      tasks={tasks}
      responsibilities={responsibilities}
      notifications={notifications}
      canManageUsers={canManageUsers(ctx)}
      canManageDuties={canManageDuties(ctx)}
      isAdmin={ctx.roleSlug === "admin"}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      serverNowIso={serverNowIso}
    />
  );
}

export default function PeoplePage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1440px] mx-auto"><DashboardSkeleton /></div>}>
      <PeopleContent />
    </Suspense>
  );
}
