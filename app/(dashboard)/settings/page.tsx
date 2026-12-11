import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import { getNotifications, getWorkspaceSettings } from "@/lib/queries";
import { SettingsClient } from "@/components/settings/SettingsClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function SettingsContent() {
  const ctx = await requireAuth();
  const [settings, notifications] = await Promise.all([
    getWorkspaceSettings(),
    getNotifications(ctx.userId),
  ]);

  return (
    <SettingsClient
      currentUser={ctx.profile}
      settings={settings}
      notifications={notifications}
      isAdmin={ctx.roleSlug === "admin"}
      canCreateTask={canCreateOrAssignTasks(ctx)}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-6 max-w-3xl mx-auto"><DashboardSkeleton /></div>}>
      <SettingsContent />
    </Suspense>
  );
}
