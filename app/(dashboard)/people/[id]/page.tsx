import { Suspense } from "react";
import { notFound } from "next/navigation";
import { canCreateOrAssignTasks, canManageDuties, canManageUsers, requireAuth } from "@/lib/auth";
import {
  getNotifications,
  getProfiles,
  getResponsibilities,
  getTaskSummaries,
} from "@/lib/queries";
import { PersonProfilePageClient } from "@/components/people/PersonProfilePageClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function PersonProfileContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireAuth();
  const [profiles, tasks, responsibilities, notifications] = await Promise.all([
    getProfiles(),
    getTaskSummaries(false),
    getResponsibilities(),
    getNotifications(ctx.userId),
  ]);

  const person = profiles.find((p) => p.id === id);
  if (!person) notFound();
  const serverNowIso = new Date().toISOString();

  return (
    <PersonProfilePageClient
      currentUser={ctx.profile}
      person={person}
      tasks={tasks}
      responsibilities={responsibilities}
      notifications={notifications}
      canManageDuties={canManageDuties(ctx)}
      canManageMemberAvatar={ctx.roleSlug === "admin" && ctx.userId !== person.id}
      canEditMemberPhone={ctx.userId === person.id || canManageUsers(ctx)}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      serverNowIso={serverNowIso}
    />
  );
}

export default function PersonProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 max-w-[1440px] mx-auto"><DashboardSkeleton /></div>}>
      <PersonProfileContent params={params} />
    </Suspense>
  );
}
