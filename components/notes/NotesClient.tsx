"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Link2, Paperclip, Pencil, Plus, Search, Share2, StickyNote, Trash2, Upload, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/providers/ToastProvider";
import { SpeechDictationButton, useSpeechDictation } from "@/components/ui/SpeechDictation";
import {
  createWorkNoteAction,
  deleteWorkNoteAction,
  updateWorkNoteAction,
  updateWorkNoteSharesAction,
  deleteWorkNoteAttachmentAction,
  createWorkNotePublicLinkAction,
  getWorkNotePublicLinkAction,
  revokeWorkNotePublicLinkAction,
} from "@/actions/work-notes";
import { uploadWorkNoteAttachment } from "@/lib/storage-upload";
import { ATTACHMENT_ACCEPT_ATTR, formatBytes, isImageFile, validateAttachmentFile } from "@/lib/storage";
import { getMaxDocumentUploadMb } from "@/lib/supabase/env";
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
  members: ProfileRecord[];
  tasks: EventLogTaskRecord[];
  notifications: NotificationRecord[];
  canCreateTask: boolean;
}

function formatUpdatedAt(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
}

function UpdatedTimestamp({ value }: { value: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const formatted = mounted
    ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : formatUpdatedAt(value).format(new Date(value));
  return <time dateTime={value}>{formatted}</time>;
}

export function NotesClient({
  currentUser,
  notes,
  members,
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
  const [search, setSearch] = useState("");
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [uploadingNoteId, setUploadingNoteId] = useState<string | null>(null);
  const [sharingNoteId, setSharingNoteId] = useState<string | null>(null);
  const [shareSelection, setShareSelection] = useState<string[]>([]);
  const [savingShares, setSavingShares] = useState(false);
  const [publicUrls, setPublicUrls] = useState<Record<string, string>>({});
  const [publicLinkBusyId, setPublicLinkBusyId] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return notes;
    return notes.filter((note) => `${note.title ?? ""}\n${note.content}`.toLocaleLowerCase().includes(query));
  }, [notes, search]);

  const resetComposer = () => {
    stopDictation();
    setComposerOpen(false);
    setEditingNote(null);
    setTitle("");
    setContent("");
    setTaskId("");
    setQueuedFiles([]);
  };

  const openNewNote = () => {
    stopDictation();
    setEditingNote(null);
    setTitle("");
    setContent("");
    setTaskId("");
    setQueuedFiles([]);
    setComposerOpen(true);
  };

  const openEditNote = (note: WorkNoteRecord) => {
    stopDictation();
    setEditingNote(note);
    setTitle(note.title ?? "");
    setContent(note.content);
    setTaskId(note.task_id ?? "");
    setQueuedFiles([]);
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

      const noteId = editingNote?.id ?? ("data" in result ? result.data?.id : undefined);
      let uploaded = 0;
      const uploadErrors: string[] = [];
      if (noteId) {
        for (const file of queuedFiles) {
          const invalid = validateAttachmentFile(file);
          if (invalid) { uploadErrors.push(invalid); continue; }
          try {
            await uploadWorkNoteAttachment(noteId, file);
            uploaded += 1;
          } catch (error) {
            uploadErrors.push(error instanceof Error ? error.message : `${file.name} failed to upload.`);
          }
        }
      }
      showToast(uploadErrors.length
        ? `Note saved; ${uploaded} file${uploaded === 1 ? "" : "s"} uploaded. ${uploadErrors.join(" ")}`
        : editingNote ? "Note updated" : "Note saved");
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

  const uploadFilesToNote = async (noteId: string, files: File[]) => {
    const failures: string[] = [];
    let uploaded = 0;
    for (const file of files) {
      const invalid = validateAttachmentFile(file);
      if (invalid) { failures.push(invalid); continue; }
      try {
        await uploadWorkNoteAttachment(noteId, file);
        uploaded += 1;
      } catch (error) {
        failures.push(error instanceof Error ? error.message : `${file.name} failed to upload.`);
      }
    }
    if (uploaded) router.refresh();
    if (failures.length) showToast(failures.join(" "), { variant: "error" });
    else if (uploaded) showToast(`Uploaded ${uploaded} file${uploaded === 1 ? "" : "s"}`);
  };

  const handleShareSave = async (note: WorkNoteRecord) => {
    setSavingShares(true);
    try {
      const result = await updateWorkNoteSharesAction({ note_id: note.id, user_ids: shareSelection });
      if (!result.ok) { showToast(result.error, { variant: "error" }); return; }
      showToast("Note sharing updated");
      setSharingNoteId(null);
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update sharing.", { variant: "error" });
    } finally { setSavingShares(false); }
  };

  const createPublicLink = async (note: WorkNoteRecord) => {
    setPublicLinkBusyId(note.id);
    try {
      const result = await createWorkNotePublicLinkAction(note.id);
      if (!result.ok) {
        showToast(result.error, { variant: "error" });
        return null;
      }
      const url = `${window.location.origin}/shared/notes/${result.data.token}`;
      setPublicUrls((current) => ({ ...current, [note.id]: url }));
      router.refresh();
      return url;
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not create a public link.", { variant: "error" });
      return null;
    } finally {
      setPublicLinkBusyId(null);
    }
  };

  const getOrCreatePublicLink = async (note: WorkNoteRecord) => {
    const cached = publicUrls[note.id];
    if (cached) return cached;
    const existing = await getWorkNotePublicLinkAction(note.id);
    if (existing.ok && existing.data) {
      const url = `${window.location.origin}/shared/notes/${existing.data.token}`;
      setPublicUrls((current) => ({ ...current, [note.id]: url }));
      return url;
    }
    if (!existing.ok && !existing.error.includes("predates secure link reuse")) {
      showToast(existing.error, { variant: "error" });
      return null;
    }
    return createPublicLink(note);
  };

  const handleSystemShare = async (note: WorkNoteRecord) => {
    const url = await getOrCreatePublicLink(note);
    if (!url) return;

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: note.title || "Shared work note",
          text: "A work note was shared with you.",
          url,
        });
        return;
      } catch (error) {
        // A dismissed native share sheet is intentional; don't replace it with a clipboard action.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      showToast("Sharing isn’t available here, so the note link was copied.");
    } catch {
      showToast("The link is ready below. Select and copy it manually.");
    }
  };

  const handleCopyPublicLink = async (note: WorkNoteRecord) => {
    const url = await getOrCreatePublicLink(note);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Public link copied");
    } catch {
      showToast("The link is ready below. Select and copy it manually.");
    }
  };

  const handleRevokePublicLink = async (note: WorkNoteRecord) => {
    if (!window.confirm("Revoke this public link? Anyone using it will lose access.")) return;
    setPublicLinkBusyId(note.id);
    try {
      const result = await revokeWorkNotePublicLinkAction(note.id);
      if (!result.ok) { showToast(result.error, { variant: "error" }); return; }
      setPublicUrls((current) => { const next = { ...current }; delete next[note.id]; return next; });
      showToast("Public link revoked");
      router.refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not revoke this link.", { variant: "error" });
    } finally { setPublicLinkBusyId(null); }
  };

  const handleRemoveAttachment = async (attachmentId: string) => {
    const result = await deleteWorkNoteAttachmentAction(attachmentId);
    if (!result.ok) { showToast(result.error, { variant: "error" }); return; }
    showToast("File removed");
    router.refresh();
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
            Keep work notes, link an open task, and share selected notes with teammates.
          </p>
          <p className="mt-1 font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Notes are private unless you share them with a teammate.
          </p>
        </div>
        {!composerOpen && (
          <Button type="button" onClick={openNewNote}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New note
          </Button>
        )}
      </div>

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search note titles and text…"
          aria-label="Search notes by title or text"
          className="w-full rounded border border-light-outline-variant bg-light-surface-container-low py-2.5 pl-10 pr-3 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface dark:placeholder:text-dark-on-surface-variant"
        />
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
            <div className="flex flex-col gap-2">
              <div>
                <p className="font-body text-label-md">Attachments</p>
                <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Images and documents, up to {getMaxDocumentUploadMb()} MB per file.
                </p>
              </div>
              <label className="inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded border border-light-outline-variant px-3 text-label-md hover:bg-light-surface-container dark:border-dark-outline-variant dark:hover:bg-dark-surface-container">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Choose files
                <input
                  type="file"
                  multiple
                  accept={ATTACHMENT_ACCEPT_ATTR}
                  onChange={(event) => {
                    setQueuedFiles((current) => [...current, ...Array.from(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                  className="sr-only"
                  aria-label="Attach images or documents to this note"
                />
              </label>
              {queuedFiles.length > 0 && (
                <ul className="flex flex-col gap-1 text-label-sm">
                  {queuedFiles.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-2 rounded bg-light-surface-container-low px-3 py-2 dark:bg-dark-surface-container">
                      <span className="min-w-0 truncate">{file.name} · {formatBytes(file.size)}</span>
                      <button type="button" onClick={() => setQueuedFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${file.name}`} className="shrink-0 text-light-on-surface-variant hover:text-danger dark:text-dark-on-surface-variant"><X className="h-4 w-4" aria-hidden="true" /></button>
                    </li>
                  ))}
                </ul>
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
      ) : filteredNotes.length === 0 ? (
        <Card className="px-5 py-10 text-center">
          <h2 className="font-headline text-title-lg">No matching notes</h2>
          <p className="mt-1 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Try a different title or phrase.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredNotes.map((note) => {
            const isOwner = note.owner_id === currentUser.id;
            return (
            <Card key={note.id} className="flex min-h-52 flex-col p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words font-headline text-title-md">
                    {note.title || "Untitled note"}
                  </h2>
                  <p className="mt-1 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Updated <UpdatedTimestamp value={note.updated_at} />
                  </p>
                  {isOwner && note.sharedWith.length > 0 && (
                    <p className="mt-1 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Shared with {note.sharedWith.length} teammate{note.sharedWith.length === 1 ? "" : "s"}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {!isOwner && (
                    <span className="px-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Shared by {note.owner?.full_name ?? "teammate"}
                    </span>
                  )}
                  {isOwner && <button
                    type="button"
                    onClick={() => {
                      setSharingNoteId(sharingNoteId === note.id ? null : note.id);
                      setShareSelection(note.sharedWith.map((member) => member.id));
                    }}
                    aria-label={`Share ${note.title || "note"}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
                  ><Share2 className="h-4 w-4" aria-hidden="true" /></button>}
                  {isOwner && <button
                    type="button"
                    onClick={() => openEditNote(note)}
                    aria-label={`Edit ${note.title || "note"}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>}
                  {isOwner && <button
                    type="button"
                    disabled={deletingId === note.id}
                    onClick={() => void handleDelete(note)}
                    aria-label={`Delete ${note.title || "note"}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded text-light-on-surface-variant hover:bg-danger-container hover:text-danger disabled:opacity-50 dark:text-dark-on-surface-variant"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>}
                </div>
              </div>
              {sharingNoteId === note.id && isOwner && (
                <div className="mt-3 rounded border border-light-outline-variant bg-light-surface-container-low p-3 dark:border-dark-outline-variant dark:bg-dark-surface-container">
                  <p className="mb-2 font-body text-label-md">Share read-only with teammates</p>
                  <div className="max-h-40 overflow-y-auto">
                    {members.filter((member) => member.id !== currentUser.id).map((member) => (
                      <label key={member.id} className="flex cursor-pointer items-center gap-2 py-1.5 text-body-sm">
                        <input type="checkbox" checked={shareSelection.includes(member.id)} onChange={(event) => setShareSelection((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} />
                        <span>{member.full_name}</span><span className="truncate text-light-on-surface-variant dark:text-dark-on-surface-variant">{member.email}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setSharingNoteId(null)}>Cancel</Button>
                    <Button type="button" disabled={savingShares} onClick={() => void handleShareSave(note)}>{savingShares ? "Saving…" : "Save sharing"}</Button>
                  </div>
                  <div className="mt-4 border-t border-light-outline-variant pt-3 dark:border-dark-outline-variant">
                    <p className="font-body text-label-md">Share with anyone by link</p>
                    <p className="mt-1 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Anyone with the link can read this note and open its files. Revoke it any time.</p>
                    {(note.publicLinkActive || publicUrls[note.id]) && <p className="mt-2 text-label-sm text-light-primary dark:text-dark-primary">A public link is active.</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button type="button" disabled={publicLinkBusyId === note.id} onClick={() => void handleSystemShare(note)}>
                        {publicLinkBusyId === note.id ? "Preparing…" : "Share"}
                      </Button>
                      {!note.publicLinkActive && !publicUrls[note.id] && <Button type="button" variant="secondary" disabled={publicLinkBusyId === note.id} onClick={() => void handleCopyPublicLink(note)}>Create & copy link</Button>}
                      {(note.publicLinkActive || publicUrls[note.id]) && <Button type="button" variant="secondary" disabled={publicLinkBusyId === note.id} onClick={() => void handleRevokePublicLink(note)}>Revoke link</Button>}
                    </div>
                    {publicUrls[note.id] && <input readOnly value={publicUrls[note.id]} aria-label="Public note link" onFocus={(event) => event.currentTarget.select()} className="mt-2 w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface" />}
                  </div>
                </div>
              )}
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
              {note.attachments.length > 0 && (
                <div className="mt-4 flex flex-col gap-2 border-t border-light-outline-variant pt-3 dark:border-dark-outline-variant">
                  <p className="flex items-center gap-1.5 font-body text-label-md"><Paperclip className="h-4 w-4" aria-hidden="true" />Files ({note.attachments.length})</p>
                  {note.attachments.map((attachment) => (
                    <div key={attachment.id} className="flex min-w-0 items-center gap-2 text-body-sm">
                      {isImageFile(attachment.content_type, attachment.file_name) ? <span className="text-light-primary dark:text-dark-primary">Image</span> : <FileText className="h-4 w-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />}
                      <a href={attachment.signedUrl ?? "#"} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-light-primary hover:underline dark:text-dark-primary">{attachment.file_name}</a>
                      <span className="shrink-0 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{formatBytes(attachment.size_bytes)}</span>
                      {isOwner && <button type="button" onClick={() => void handleRemoveAttachment(attachment.id)} aria-label={`Remove ${attachment.file_name}`} className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:text-danger dark:text-dark-on-surface-variant"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
                    </div>
                  ))}
                </div>
              )}
              {isOwner && (
                <label className="mt-3 inline-flex min-h-9 w-fit cursor-pointer items-center gap-2 rounded border border-light-outline-variant px-2.5 text-label-sm hover:bg-light-surface-container dark:border-dark-outline-variant dark:hover:bg-dark-surface-container">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {uploadingNoteId === note.id ? "Uploading…" : "Add files"}
                  <input type="file" multiple accept={ATTACHMENT_ACCEPT_ATTR} disabled={uploadingNoteId === note.id} className="sr-only" onChange={async (event) => {
                    const files = Array.from(event.target.files ?? []);
                    event.target.value = "";
                    if (!files.length) return;
                    setUploadingNoteId(note.id);
                    try { await uploadFilesToNote(note.id, files); }
                    finally { setUploadingNoteId(null); }
                  }} aria-label={`Add files to ${note.title || "note"}`} />
                </label>
              )}
            </Card>
          );})}
        </div>
      )}
    </AppShell>
  );
}
