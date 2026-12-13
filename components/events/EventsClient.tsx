"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin, Plus, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EventLogFormModal } from "@/components/events/EventLogFormModal";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { useToast } from "@/components/providers/ToastProvider";
import type {
  EventLogRecord,
  EventLogTaskRecord,
  NotificationRecord,
  ProfileRecord,
} from "@/types/cadence";

function formatEventDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function EventsClient({
  currentUser,
  events,
  tasks,
  notifications,
  canCreateTask,
  canCreateEvents,
}: {
  currentUser: ProfileRecord;
  events: EventLogRecord[];
  tasks: EventLogTaskRecord[];
  notifications: NotificationRecord[];
  canCreateTask: boolean;
  canCreateEvents: boolean;
}) {
  const { showToast } = useToast();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventLogRecord | null>(null);
  const query = search.trim().toLowerCase();
  const filteredEvents = useMemo(
    () =>
      events.filter((event) =>
        [
          event.title,
          event.location,
          event.experience,
          event.creator?.full_name,
          ...event.linkedTasks.flatMap((task) => [task.task_key, task.title]),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query),
      ),
    [events, query],
  );

  const openCreate = () => {
    setEditingEvent(null);
    setModalOpen(true);
  };

  return (
    <AppShell
      currentUser={currentUser}
      notifications={notifications}
      canCreateTask={canCreateTask}
      onMarkNotificationRead={async (id) => {
        const result = await markNotificationReadAction(id);
        if (!result.ok) showToast(result.error, { variant: "error" });
      }}
      onMarkAllRead={async () => {
        const result = await markAllNotificationsReadAction();
        if (!result.ok) showToast(result.error, { variant: "error" });
      }}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline text-headline-lg">Event logging</h1>
          <p className="mt-1 max-w-2xl text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Share events you attend, capture what you learned, and connect the
            experience to team tasks.
          </p>
        </div>
        {canCreateEvents && (
          <Button
            onClick={openCreate}
            className="w-full sm:w-auto"
            style={{
              color: "white",
            }}
          >
            <Plus
              className="h-[18px] w-[18px]"
              aria-hidden="true"
              style={{
                color: "white",
              }}
            />
            Log an event
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 min-[440px]:grid-cols-2">
        <Card className="flex items-center gap-3 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-title-lg tabular-nums">
              {events.length}
            </p>
            <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Shared event logs
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-mono text-title-lg tabular-nums">
              {events.reduce(
                (sum, event) => sum + event.linkedTaskIds.length,
                0,
              )}
            </p>
            <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Task connections
            </p>
          </div>
        </Card>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search events, locations, experiences, or tasks..."
          aria-label="Search event logs"
          className="w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low py-2.5 pl-10 pr-3 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
        />
      </div>

      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
          title={query ? "No matching events" : "No event logs yet"}
          description={
            query
              ? "Try another search term."
              : "Log a conference, workshop, customer visit, or any event you want to share with the team."
          }
          action={
            canCreateEvents && !query ? (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Log your first event
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section
          aria-label="Event logs"
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {filteredEvents.map((event) => {
            const image = event.attachments.find(
              (attachment) =>
                attachment.content_type?.startsWith("image/") &&
                attachment.signedUrl,
            );
            const canEdit =
              event.created_by === currentUser.id ||
              currentUser.role?.slug === "admin" ||
              currentUser.role?.slug === "manager" ||
              currentUser.role?.slug === "team_lead";
            return (
              <Card
                key={event.id}
                className="overflow-hidden transition-colors hover:border-light-primary dark:hover:border-dark-primary"
              >
                {image?.signedUrl && (
                  <Image
                    src={image.signedUrl}
                    alt={image.file_name}
                    width={720}
                    height={240}
                    unoptimized
                    className="h-40 w-full object-cover"
                  />
                )}
                <div className="flex flex-col gap-3 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {formatEventDate(event.event_date)}
                      </p>
                      <h2 className="mt-1 line-clamp-2 font-headline text-headline-md">
                        {event.title}
                      </h2>
                    </div>
                    <Badge className="bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">
                      {event.linkedTaskIds.length} task
                      {event.linkedTaskIds.length === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  {event.location && (
                    <p className="flex min-w-0 items-center gap-1.5 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{event.location}</span>
                    </p>
                  )}
                  <p className="min-h-10 line-clamp-2 whitespace-pre-line text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {event.experience || "No experience notes added yet."}
                  </p>
                  <div className="flex items-center justify-between gap-3 border-t border-light-outline-variant dark:border-dark-outline-variant pt-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar
                        src={event.creator?.avatar_url ?? null}
                        name={event.creator?.full_name ?? "Team member"}
                        size="xs"
                      />
                      <span className="truncate text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {event.creator?.full_name ?? "Former team member"}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEvent(event);
                            setModalOpen(true);
                          }}
                          className="text-label-md text-light-primary hover:underline dark:text-dark-primary"
                        >
                          Edit
                        </button>
                      )}
                      <Link
                        href={`/events/${event.id}`}
                        className="text-label-md font-semibold text-light-primary hover:underline dark:text-dark-primary"
                      >
                        Open log
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </section>
      )}

      <EventLogFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eventLog={editingEvent}
        tasks={tasks}
        onSaved={() => router.refresh()}
      />
    </AppShell>
  );
}
