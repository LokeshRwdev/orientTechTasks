"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Drawer } from "@/components/ui/Overlays";
import type { ProfileRecord, ProjectRecord, TaskRecord, TaskSummary } from "@/types/cadence";

const NewTaskModal = dynamic(() => import("./NewTaskModal").then((mod) => mod.NewTaskModal));
const TaskDetailDrawer = dynamic(() => import("./TaskDetailDrawer").then((mod) => mod.TaskDetailDrawer));

interface TaskOverlaysProps {
  selectedTask: TaskSummary | null;
  onCloseTask: () => void;
  creating: boolean;
  onCloseCreate: () => void;
  tasks: TaskSummary[];
  projects: ProjectRecord[];
  users: ProfileRecord[];
  currentUserId: string;
  canEdit: boolean;
  serverNowIso: string;
}

export function TaskOverlays(props: TaskOverlaysProps) {
  const router = useRouter();
  const { selectedTask, creating, onCloseCreate, users, projects, tasks } = props;
  return (
    <>
      {selectedTask && (
        <SelectedTask
          key={`${props.currentUserId}:${selectedTask.id}`}
          {...props}
          selectedTask={selectedTask}
        />
      )}
      {creating && (
        <Suspense fallback={<Drawer open onClose={onCloseCreate}><p role="status">Opening new task…</p></Drawer>}>
          <NewTaskModal
            open
            onClose={onCloseCreate}
            users={users}
            projects={projects}
            existingTasks={tasks}
            onCreated={() => router.refresh()}
          />
        </Suspense>
      )}
    </>
  );
}

function SelectedTask({
  selectedTask, users, currentUserId, canEdit, serverNowIso, onCloseTask,
}: TaskOverlaysProps & { selectedTask: TaskSummary }) {
  const router = useRouter();
  const { data, isError, refetch } = useQuery({
    // Refresh details along with the list after edits and realtime updates.
    // The keyed component can retain the previous result only for this task.
    queryKey: ["task", currentUserId, selectedTask.id, serverNowIso],
    queryFn: async ({ signal }): Promise<TaskRecord> => {
      const response = await fetch(`/api/tasks/${selectedTask.id}`, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("Could not load task");
      return response.json();
    },
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 0,
  });

  const pending = (
    <Drawer open onClose={onCloseTask} labelledBy="pending-task-title">
      <h2 id="pending-task-title" className="font-headline text-headline-md">{selectedTask.title}</h2>
      {isError ? (
        <div role="alert">
          <p>Could not load this task. It may have moved or you may have lost access.</p>
          <button type="button" className="mt-3 underline" onClick={() => void refetch()}>Try again</button>
        </div>
      ) : <p role="status">Loading task details…</p>}
      <button type="button" className="self-start underline" onClick={onCloseTask}>Close</button>
    </Drawer>
  );

  // Request the drawer code and its data together on first open.
  return (
    <Suspense fallback={pending}>
      {!data && pending}
      <TaskDetailDrawer
        task={data ?? null}
        users={users}
        currentUserId={currentUserId}
        canEdit={canEdit}
        serverNowIso={serverNowIso}
        onClose={onCloseTask}
        onRefresh={() => router.refresh()}
      />
    </Suspense>
  );
}
