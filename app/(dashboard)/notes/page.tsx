import { Suspense } from "react";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import { getNotifications, getProfiles, getUnfinishedNoteTasks, getWorkNotes } from "@/lib/queries";
import { NotesClient } from "@/components/notes/NotesClient";
import { DashboardSkeleton } from "@/components/ui/Feedback";

async function NotesContent() {
  const ctx = await requireAuth();
  const notifications = getNotifications(ctx.userId);
  const [notes, tasks, members] = await Promise.all([
    getWorkNotes(),
    getUnfinishedNoteTasks(),
    getProfiles(),
  ]);

  return (
    <NotesClient
      currentUser={ctx.profile}
      notes={notes}
      members={members}
      tasks={tasks}
      notifications={notifications}
      canCreateTask={canCreateOrAssignTasks(ctx)}
    />
  );
}

export default function NotesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1440px] p-4 sm:p-6"><DashboardSkeleton /></div>}>
      <NotesContent />
    </Suspense>
  );
}
