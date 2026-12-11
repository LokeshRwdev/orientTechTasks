import { Suspense } from "react";
import { canCreateOrAssignTasks, canManageDuties, requireAuth } from "@/lib/auth";
import { getNotifications, getRolesWithDetails } from "@/lib/queries";
import { RolesClient } from "@/components/roles/RolesClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function RolesContent() {
  const ctx = await requireAuth();
  const [roles, notifications] = await Promise.all([
    getRolesWithDetails(),
    getNotifications(ctx.userId),
  ]);

  return (
    <RolesClient
      currentUser={ctx.profile}
      roles={roles}
      notifications={notifications}
      isAdmin={ctx.roleSlug === "admin"}
      canManageDuties={canManageDuties(ctx)}
      canCreateTask={canCreateOrAssignTasks(ctx)}
    />
  );
}

export default function RolesPage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1440px] mx-auto"><DashboardSkeleton /></div>}>
      <RolesContent />
    </Suspense>
  );
}
