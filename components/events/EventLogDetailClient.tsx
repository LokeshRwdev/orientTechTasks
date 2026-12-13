"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Link2,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { deleteEventLogAction } from "@/actions/event-logs";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { EventLogAttachments } from "@/components/events/EventLogAttachments";
import { EventLogFormModal } from "@/components/events/EventLogFormModal";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Overlays";
import { useToast } from "@/components/providers/ToastProvider";
import type {
  EventLogRecord,
  EventLogTaskRecord,
  NotificationRecord,
  ProfileRecord,
} from "@/types/cadence";

function formatEventDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function EventLogDetailClient({
  currentUser,
  eventLog,
  tasks,
  notifications,
  canCreateTask,
  canEdit,
}: {
  currentUser: ProfileRecord;
  eventLog: EventLogRecord;
  tasks: EventLogTaskRecord[];
  notifications: NotificationRecord[];
  canCreateTask: boolean;
  canEdit: boolean;
}) {
  const { showToast } = useToast();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    const result = await deleteEventLogAction(eventLog.id);
    setDeleting(false);
    if (!result.ok) {
      showToast(result.error, { variant: "error" });
      return;
    }
    showToast("Event log deleted");
    router.push("/events");
  };

  const hiddenLinkedTasks = Math.max(
    0,
    eventLog.linkedTaskIds.length - eventLog.linkedTasks.length,
  );

  return (
    <AppShell
      currentUser={currentUser}
      notifications={notifications}
      canCreateTask={canCreateTask}
      onMarkNotificationRead={async (id) => {
        const result = await markNotificationReadAction(id);
        if (!result.ok) showToast(result.error, { variant: "error" });
        router.refresh();
      }}
      onMarkAllRead={async () => {
        const result = await markAllNotificationsReadAction();
        if (!result.ok) showToast(result.error, { variant: "error" });
        router.refresh();
      }}
    >
      <Link
        href="/events"
        className="inline-flex w-fit items-center gap-1.5 rounded px-2 py-1.5 text-label-lg text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Event logging
      </Link>

      <Card className="flex flex-col gap-5 p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              <span>{formatEventDate(eventLog.event_date)}</span>
            </div>
            <h1 className="mt-2 break-words font-headline text-headline-lg sm:text-display-sm">
              {eventLog.title}
            </h1>
            {eventLog.location && (
              <p className="mt-2 flex items-start gap-2 text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {eventLog.location}
              </p>
            )}
          </div>
          {canEdit && (
            <div className="flex shrink-0 gap-2">
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
              <Button variant="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-light-outline-variant dark:border-dark-outline-variant pt-4">
          <Avatar
            src={eventLog.creator?.avatar_url ?? null}
            name={eventLog.creator?.full_name ?? "Team member"}
            size="sm"
          />
          <div className="min-w-0">
            <p className="truncate text-label-lg">
              {eventLog.creator?.full_name ?? "Former team member"}
            </p>
            <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Shared {new Date(eventLog.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col gap-3 p-4 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary">
              <span className="font-headline text-title-md">✦</span>
            </span>
            <h2 className="font-headline text-headline-md">Experience and takeaways</h2>
          </div>
          {eventLog.experience ? (
            <p className="whitespace-pre-wrap break-words text-body-md leading-relaxed text-light-on-surface dark:text-dark-on-surface">
              {eventLog.experience}
            </p>
          ) : (
            <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No experience notes have been added yet.
            </p>
          )}
        </Card>

        <Card className="flex flex-col gap-3 p-4 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
              <h2 className="font-headline text-headline-md">Related tasks</h2>
            </div>
            <Badge className="bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">
              {eventLog.linkedTaskIds.length}
            </Badge>
          </div>
          {eventLog.linkedTasks.length === 0 && hiddenLinkedTasks === 0 ? (
            <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No tasks are linked to this event.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {eventLog.linkedTasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/tasks/${task.id}`}
                  className="flex min-w-0 items-start justify-between gap-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3 hover:border-light-primary dark:hover:border-dark-primary"
                >
                  <span className="min-w-0">
                    <span className="mr-2 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {task.task_key}
                    </span>
                    <span className="text-body-sm font-medium">{task.title}</span>
                  </span>
                  <Badge className="bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">
                    {task.status.replaceAll("_", " ")}
                  </Badge>
                </Link>
              ))}
              {hiddenLinkedTasks > 0 && (
                <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {hiddenLinkedTasks} linked task{hiddenLinkedTasks === 1 ? " is" : "s are"} hidden because you do not have access.
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card className="flex flex-col gap-4 p-4 sm:p-6">
        <EventLogAttachments
          eventLogId={eventLog.id}
          attachments={eventLog.attachments}
          canEdit={canEdit}
          onChanged={() => router.refresh()}
        />
      </Card>

      <EventLogFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        eventLog={eventLog}
        tasks={tasks}
        onSaved={() => router.refresh()}
      />

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete event log"
        titleId="delete-event-log-title"
        maxWidthClass="max-w-md"
      >
        <p className="text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Delete “{eventLog.title}”? This also removes its files and task links.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteOpen(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleDelete()} disabled={deleting}>
            {deleting ? "Deleting…" : "Delete event"}
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
