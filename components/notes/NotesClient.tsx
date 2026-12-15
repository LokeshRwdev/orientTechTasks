"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Link2, Pencil, Plus, StickyNote, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/providers/ToastProvider";
import { SpeechDictationButton, useSpeechDictation } from "@/components/ui/SpeechDictation";
import {
  createWorkNoteAction,
  deleteWorkNoteAction,
  updateWorkNoteAction,
} from "@/actions/work-notes";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import type {
  EventLogTaskRecord,
  NotificationRecord,
  ProfileRecord,
  WorkNoteRecord,
} from "@/types/cadence";

interface NotesClientProps {
  currentUser: ProfileRecord;
  notes: WorkNoteRecord[];
  tasks: EventLogTaskRecord[];
  notifications: NotificationRecord[];
  canCreateTask: boolean;
}

function formatUpdatedAt(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function NotesClient({
  currentUser,
  notes,
  tasks,
  notifications,
  canCreateTask,
}: NotesClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const {
    activeField: dictatingField,
    status: dictationStatus,
    toggle: toggleDictation,
    stop: stopDictation,
  } = useSpeechDictation();
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<WorkNoteRecord | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [taskId, setTaskId] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetComposer = () => {
    stopDictation();
    setComposerOpen(false);
    setEditingNote(null);
    setTitle("");
    setContent("");
    setTaskId("");
  };

  const openNewNote = () => {
    stopDictation();
    setEditingNote(null);
    setTitle("");
    setContent("");
    setTaskId("");
    setComposerOpen(true);
  };

  const openEditNote = (note: WorkNoteRecord) => {
    stopDictation();
    setEditingNote(note);
    setTitle(note.title ?? "");
    setContent(note.content);
    setTaskId(note.task_id ?? "");
    setComposerOpen(true);
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    const values = {
      title: title.trim() || null,
      content: content.trim(),
      task_id: taskId || null,
    };

    try {
      const result = editingNote
        ? await updateWorkNoteAction({ id: editingNote.id, ...values })
        : await createWorkNoteAction(values);
      if (!result.ok) {
        showToast(result.error, { variant: "error" });
        return;
      }

      showToast(editingNote ? "Note updated" : "Note saved");
      resetComposer();
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not save this note.", {
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (note: WorkNoteRecord) => {
    if (!window.confirm("Delete this note? This cannot be undone.")) return;
    setDeletingId(note.id);
    try {
      const result = await deleteWorkNoteAction(note.id);
      if (!result.ok) {
        showToast(result.error, { variant: "error" });
        return;
      }
      showToast("Note deleted");
      if (editingNote?.id === note.id) resetComposer();
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not delete this note.", {
        variant: "error",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell
      currentUser={currentUser}
      notifications={notifications}
      onMarkNotificationRead={async (id) => {
        await markNotificationReadAction(id);
        router.refresh();
      }}
      onMarkAllRead={async () => {
        await markAllNotificationsReadAction();
        router.refresh();
      }}
      canCreateTask={canCreateTask}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg">Work notes</h1>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Keep notes for your work and link them to an open task when useful.
          </p>
          <p className="mt-1 font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Your notes are private to you.
          </p>
        </div>
        {!composerOpen && (
          <Button type="button" onClick={openNewNote}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New note
          </Button>
        )}
      </div>

      {composerOpen && (
        <Card className="p-4 sm:p-6">
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-headline text-headline-md">
                {editingNote ? "Edit note" : "New note"}
              </h2>
              <button
                type="button"
                onClick={resetComposer}
                disabled={saving}
                aria-label="Close note editor"
                className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="work-note-title" className="font-body text-label-md">Title (optional)</label>
              <div className="relative">
                <input
                  id="work-note-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={160}
                  placeholder="Give this note a title"
                  className="w-full rounded bg-light-surface-container-low py-2.5 pl-3 pr-12 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant"
                />
                <span className="absolute right-1 top-1/2 -translate-y-1/2">
                  <SpeechDictationButton
                    active={dictatingField === "note-title"}
                    onClick={() => void toggleDictation("note-title", title, setTitle)}
                    fieldLabel="note title"
                  />
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="work-note-content" className="font-body text-label-md">Note</label>
              <div className="relative">
                <textarea
                  id="work-note-content"
                  value={content}
                  onChange={(event) => setContent(event.target.value)}
                  maxLength={20000}
                  rows={6}
                  required
                  placeholder="Write down details, reminders, or ideas…"
                  className="min-h-36 w-full resize-y rounded bg-light-surface-container-low py-2.5 pl-3 pr-12 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant"
                />
                <span className="absolute right-1 top-1">
                  <SpeechDictationButton
                    active={dictatingField === "note-content"}
                    onClick={() => void toggleDictation("note-content", content, setContent)}
                    fieldLabel="note"
                  />
                </span>
              </div>
              {dictationStatus && (
                <p className="font-body text-label-md text-light-primary dark:text-dark-primary" aria-live="polite">
                  {dictationStatus} {dictatingField && `For ${dictatingField === "note-title" ? "title" : "note"}.`}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="work-note-task" className="font-body text-label-md">Link to an unfinished task (optional)</label>
              <select
                id="work-note-task"
                value={taskId}
                onChange={(event) => setTaskId(event.target.value)}
                className="w-full rounded bg-light-surface-container-low px-3 py-2.5 text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:bg-dark-surface-container dark:text-dark-on-surface"
              >
                <option value="">No linked task</option>
                {editingNote?.task_id &&
                  editingNote.task &&
                  !tasks.some((task) => task.id === editingNote.task_id) && (
                    <option value={editingNote.task_id}>
                      {editingNote.task.task_key} · {editingNote.task.title} (existing link)
                    </option>
                  )}
                {tasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.task_key} · {task.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={saving} onClick={resetComposer}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || content.trim().length === 0}>
                <FileText className="h-4 w-4" aria-hidden="true" />
                {saving ? "Saving…" : editingNote ? "Save note" : "Create note"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {notes.length === 0 ? (
        <Card className="flex flex-col items-center px-5 py-12 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">
            <StickyNote className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-headline text-title-lg">No notes yet</h2>
          <p className="mt-1 max-w-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Save useful work details here. You can attach a note to an unfinished task.
          </p>
          {!composerOpen && (
            <Button type="button" className="mt-4" onClick={openNewNote}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first note
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {notes.map((note) => (
            <Card key={note.id} className="flex min-h-52 flex-col p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words font-headline text-title-md">
                    {note.title || "Untitled note"}
                  </h2>
                  <p className="mt-1 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Updated {formatUpdatedAt(note.updated_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditNote(note)}
                    aria-label={`Edit ${note.title || "note"}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === note.id}
                    onClick={() => void handleDelete(note)}
                    aria-label={`Delete ${note.title || "note"}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-danger-container hover:text-danger disabled:opacity-50 dark:text-dark-on-surface-variant"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <p className="mt-4 flex-1 whitespace-pre-wrap break-words font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                {note.content}
              </p>
              {note.task && (
                <Link
                  href={`/tasks/${note.task.id}`}
                  className="mt-4 inline-flex max-w-full items-center gap-1.5 self-start rounded-full bg-light-secondary-container px-3 py-1.5 font-body text-label-sm text-light-on-secondary-container hover:underline dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{note.task.task_key} · {note.task.title}</span>
                </Link>
              )}
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
