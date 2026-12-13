"use client";

import React, { useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Paperclip, X } from "lucide-react";
import {
  createEventLogAction,
  updateEventLogAction,
} from "@/actions/event-logs";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Overlays";
import type { EventLogRecord, EventLogTaskRecord } from "@/types/cadence";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function localDateInputValue() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface EventLogFormModalProps {
  open: boolean;
  onClose: () => void;
  eventLog: EventLogRecord | null;
  tasks: EventLogTaskRecord[];
  onSaved: () => void;
}

export function EventLogFormModal({
  open,
  onClose,
  eventLog,
  tasks,
  onSaved,
}: EventLogFormModalProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState(localDateInputValue());
  const [location, setLocation] = useState("");
  const [experience, setExperience] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [taskSearch, setTaskSearch] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });

  useEffect(() => {
    if (!open) return;
    setTitle(eventLog?.title ?? "");
    setEventDate(eventLog?.event_date ?? localDateInputValue());
    setLocation(eventLog?.location ?? "");
    setExperience(eventLog?.experience ?? "");
    setSelectedTaskIds(eventLog?.linkedTaskIds ?? []);
    setTaskSearch("");
    setFiles([]);
    setUploadProgress({ done: 0, total: 0 });
  }, [open, eventLog]);

  const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    const accepted: File[] = [];
    for (const file of picked) {
      if (file.size === 0) {
        showToast(`${file.name} is empty and was skipped.`, { variant: "error" });
      } else if (file.size > MAX_FILE_SIZE) {
        showToast(`${file.name} exceeds the 10 MB per-file limit.`, {
          variant: "error",
        });
      } else if (files.length + accepted.length >= MAX_FILES) {
        showToast(`You can attach up to ${MAX_FILES} files per event.`, {
          variant: "error",
        });
        break;
      } else {
        accepted.push(file);
      }
    }
    if (accepted.length) setFiles((current) => [...current, ...accepted]);
  };

  const toggleTask = (taskId: string) => {
    setSelectedTaskIds((current) =>
      current.includes(taskId)
        ? current.filter((id) => id !== taskId)
        : [...current, taskId],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      const values = {
        title: title.trim(),
        event_date: eventDate,
        location: location.trim() || null,
        experience: experience.trim() || null,
        task_ids: selectedTaskIds,
      };
      let eventLogId: string;
      if (eventLog) {
        const result = await updateEventLogAction({ id: eventLog.id, ...values });
        if (!result.ok) {
          showToast(result.error, { variant: "error" });
          return;
        }
        eventLogId = eventLog.id;
      } else {
        const result = await createEventLogAction(values);
        if (!result.ok) {
          showToast(result.error, { variant: "error" });
          return;
        }
        eventLogId = result.data.id;
      }
      const failedFiles: string[] = [];
      if (files.length > 0) {
        setUploadProgress({ done: 0, total: files.length });
        for (const [index, file] of files.entries()) {
          const body = new FormData();
          body.append("file", file);
          try {
            const response = await fetch(
              `/api/events/${eventLogId}/attachments`,
              { method: "POST", body },
            );
            const responseBody = (await response.json()) as { error?: string };
            if (!response.ok) {
              throw new Error(responseBody.error || "Upload failed");
            }
          } catch {
            failedFiles.push(file.name);
          } finally {
            setUploadProgress({ done: index + 1, total: files.length });
          }
        }
      }

      if (failedFiles.length > 0) {
        showToast(
          `Event saved, but ${failedFiles.length} file${failedFiles.length === 1 ? "" : "s"} failed to upload. Reopen the event to retry.`,
          { variant: "error", durationMs: 7000 },
        );
      } else {
        showToast(eventLog ? "Event log updated" : "Event logged successfully");
      }
      onSaved();
      onClose();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not save this event.",
        { variant: "error" },
      );
    } finally {
      setSaving(false);
      setUploadProgress({ done: 0, total: 0 });
    }
  };

  const normalizedSearch = taskSearch.trim().toLowerCase();
  const visibleTasks = tasks.filter((task) =>
    `${task.task_key} ${task.title}`.toLowerCase().includes(normalizedSearch),
  );
  const hiddenSelectedCount = selectedTaskIds.filter(
    (id) => !tasks.some((task) => task.id === id),
  ).length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={eventLog ? "Edit event log" : "Log an event"}
      titleId="event-log-modal-title"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="event-title" className="font-body text-label-md">
              Event name
            </label>
            <input
              id="event-title"
              required
              minLength={2}
              maxLength={180}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Product leadership summit"
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="event-date" className="font-body text-label-md">
              Date attended
            </label>
            <input
              id="event-date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="event-location" className="font-body text-label-md">
              Location
            </label>
            <input
              id="event-location"
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Venue, city, or online"
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="event-experience" className="font-body text-label-md">
            Experience and takeaways
          </label>
          <textarea
            id="event-experience"
            rows={5}
            maxLength={10000}
            value={experience}
            onChange={(e) => setExperience(e.target.value)}
            placeholder="What did you learn? Who did you meet? Add notes or highlights from the event."
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-body text-label-md">Related tasks</p>
              <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Select the work connected to this event.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-2.5 py-1 font-mono text-mono-sm">
              {selectedTaskIds.length} selected
            </span>
          </div>
          {tasks.length > 4 && (
            <input
              type="search"
              value={taskSearch}
              onChange={(e) => setTaskSearch(e.target.value)}
              aria-label="Search tasks to link"
              placeholder="Find a task..."
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-sm"
            />
          )}
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant p-2">
            {visibleTasks.length === 0 ? (
              <p className="p-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No tasks match your search.
              </p>
            ) : (
              visibleTasks.map((task) => (
                <label
                  key={task.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded px-2 py-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
                >
                  <input
                    type="checkbox"
                    checked={selectedTaskIds.includes(task.id)}
                    onChange={() => toggleTask(task.id)}
                    className="mt-0.5 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="mr-2 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {task.task_key}
                    </span>
                    <span className="text-body-sm">{task.title}</span>
                  </span>
                </label>
              ))
            )}
          </div>
          {hiddenSelectedCount > 0 && (
            <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {hiddenSelectedCount} previously linked task{hiddenSelectedCount === 1 ? " is" : "s are"} archived or unavailable; existing links will be kept.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-body text-label-md">Photos and documents</p>
              <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Up to 10 files, 10 MB each
              </p>
            </div>
            <label
              htmlFor="event-log-files"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              Add files
            </label>
            <input
              id="event-log-files"
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md"
              onChange={handleFiles}
              className="sr-only"
            />
          </div>
          {eventLog && eventLog.attachments.length > 0 && (
            <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {eventLog.attachments.length} existing file{eventLog.attachments.length === 1 ? "" : "s"}; add more here or manage them on the event page.
            </p>
          )}
          {files.length > 0 && (
            <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto rounded border border-light-outline-variant dark:border-dark-outline-variant p-2">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                  className="flex min-w-0 items-center gap-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container px-2 py-1.5"
                >
                  {file.type.startsWith("image/") ? (
                    <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-body-sm">{file.name}</span>
                  <span className="shrink-0 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatSize(file.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                    aria-label={`Remove ${file.name}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded hover:bg-light-surface-container-high hover:text-danger dark:hover:bg-dark-surface-container-high"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {uploadProgress.total > 0 && (
            <p className="text-label-md text-light-primary dark:text-dark-primary" aria-live="polite">
              Uploading files {uploadProgress.done}/{uploadProgress.total}…
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-light-outline-variant dark:border-dark-outline-variant pt-3">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving event…" : eventLog ? "Save changes" : "Log event"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
