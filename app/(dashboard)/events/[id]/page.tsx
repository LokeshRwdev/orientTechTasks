import { Suspense } from "react";
import { notFound } from "next/navigation";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import { EventLogDetailClient } from "@/components/events/EventLogDetailClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";
import { getEventLogById, getLinkableTasks, getNotifications } from "@/lib/queries";

async function EventLogContent({ eventLogId }: { eventLogId: string }) {
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [eventLog, tasks] = await Promise.all([
    getEventLogById(eventLogId),
    getLinkableTasks(),
  ]);
  if (!eventLog) notFound();

  const canEdit =
    eventLog.created_by === ctx.userId ||
    ctx.roleSlug === "admin" ||
    ctx.roleSlug === "manager" ||
    ctx.roleSlug === "team_lead";

  return (
    <EventLogDetailClient
      currentUser={ctx.profile}
      eventLog={eventLog}
      tasks={tasks}
      notifications={notifications}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      canEdit={canEdit}
    />
  );
}

export default async function EventLogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1440px] p-4 sm:p-6"><DashboardSkeleton /></div>}>
      <EventLogContent eventLogId={id} />
    </Suspense>
  );
}
