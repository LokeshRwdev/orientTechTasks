import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import { EventsClient } from "@/components/events/EventsClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";
import { getEventLogs, getLinkableTasks, getNotifications } from "@/lib/queries";

async function EventsContent() {
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [events, tasks] = await Promise.all([
    getEventLogs(),
    getLinkableTasks(),
  ]);
  return (
    <EventsClient
      currentUser={ctx.profile}
      events={events}
      tasks={tasks}
      notifications={notifications}
      canCreateTask={canCreateOrAssignTasks(ctx)}
      canCreateEvents={ctx.roleSlug !== "viewer"}
    />
  );
}

export default function EventsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1440px] p-4 sm:p-6"><DashboardSkeleton /></div>}>
      <EventsContent />
    </Suspense>
  );
}
