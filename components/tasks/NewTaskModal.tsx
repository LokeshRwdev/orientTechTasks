"use client";

import React, { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileText, Image as ImageIcon, Mic, MicOff, Paperclip, X } from "lucide-react";
import { Modal } from "@/components/ui/Overlays";
import { Button } from "@/components/ui/Button";
import { createTaskAction } from "@/actions/tasks";
import { useToast } from "@/components/providers/ToastProvider";
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatBytes,
  isImageFile,
  validateAttachmentFile,
} from "@/lib/storage";
import { getMaxDocumentUploadMb } from "@/lib/supabase/env";
import { uploadTaskAttachment } from "@/lib/storage-upload";
import type {
  ProfileRecord,
  ProjectRecord,
  ResponsibilityRecord,
  TaskRecord,
} from "@/types/cadence";
import type { TaskPriority, TaskStatus } from "@/types/database";

const formSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(180),
  description: z.string().trim().max(4000).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  status: z.enum(["todo", "in_progress", "in_review", "blocked", "done"]),
  due_date: z.string().optional(),
  estimated_hours: z.coerce.number().min(0).max(1000),
  project_id: z.string().optional(),
  linked_task_id: z.string().optional(),
  assignee_ids: z.array(z.string()),
  tags_raw: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;
const MAX_ATTACHMENTS = 10;

interface NewTaskModalProps {
  open: boolean;
  onClose: () => void;
  users: ProfileRecord[];
  projects: ProjectRecord[];
  existingTasks?: TaskRecord[];
  responsibilities?: ResponsibilityRecord[];
  defaultStatus?: TaskStatus;
  onCreated: () => void;
}

function getDefaultDueDate() {
  return new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
}

type DictationField = "title" | "description";

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type LanguagePackStatus =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable";

interface SpeechRecognitionConstructorWithPacks
  extends SpeechRecognitionConstructor {
  available?: (options: {
    langs: string[];
    processLocally: true;
  }) => Promise<LanguagePackStatus>;
  install?: (options: {
    langs: string[];
    processLocally: true;
  }) => Promise<boolean>;
}

function DictationButton({
  active,
  onClick,
  fieldLabel,
}: {
  active: boolean;
  onClick: () => void;
  fieldLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${active ? "Stop" : "Start"} speech dictation for ${fieldLabel}`}
      aria-pressed={active}
      title={active ? "Stop dictation" : "Dictate with speech recognition"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
        active
          ? "bg-danger-container text-danger"
          : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
      }`}
    >
      {active ? (
        <MicOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Mic className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function NewTaskModal({
  open,
  onClose,
  users,
  projects,
  existingTasks = [],
  defaultStatus = "todo",
  onCreated,
}: NewTaskModalProps) {
  const linkableTasks = existingTasks.filter((task) => !task.archived);
  const { showToast } = useToast();
  const [dictatingField, setDictatingField] = useState<DictationField | null>(
    null,
  );
  const [dictationStatus, setDictationStatus] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const dictationBaseRef = useRef("");
  const dictationAttemptRef = useRef(0);

  const form = useForm<FormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(formSchema) as any,
    defaultValues: {
      title: "",
      description: "",
      priority: "medium",
      status: defaultStatus,
      due_date: "",
      estimated_hours: 6,
      project_id: projects[0]?.id ?? "",
      linked_task_id: "",
      assignee_ids: users[0] ? [users[0].id] : [],
      tags_raw: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      title: "",
      description: "",
      priority: "medium",
      status: defaultStatus,
      due_date: getDefaultDueDate(),
      estimated_hours: 6,
      project_id: projects[0]?.id ?? "",
      linked_task_id: "",
      assignee_ids: users[0] ? [users[0].id] : [],
      tags_raw: "",
    });
  }, [open, defaultStatus, projects, users, form]);

  useEffect(() => {
    if (open) return;
    dictationAttemptRef.current += 1;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
  }, [open]);

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
    },
    [],
  );

  const stopDictation = () => {
    dictationAttemptRef.current += 1;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setDictatingField(null);
    setDictationStatus(null);
  };

  const toggleDictation = async (field: DictationField) => {
    if (dictatingField === field) {
      stopDictation();
      return;
    }
    if (recognitionRef.current) stopDictation();

    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = (speechWindow.SpeechRecognition ??
      speechWindow.webkitSpeechRecognition) as
      | SpeechRecognitionConstructorWithPacks
      | undefined;
    if (!Recognition) {
      showToast("On-device speech recognition is not supported by this browser.", {
        variant: "error",
      });
      return;
    }

    const requestId = ++dictationAttemptRef.current;
    setDictatingField(field);
    setDictationStatus("Preparing speech recognition…");

    let locale = navigator.language || "en-US";
    let canRunLocally = false;
    try {
      if (Recognition.available) {
        const locales = [locale];
        if (locale.toLowerCase().startsWith("en-")) {
          locales.push("en-US", "en-GB");
        }

        let selectedLocale: string | null = null;
        for (const candidate of [...new Set(locales)]) {
          let availability: LanguagePackStatus;
          try {
            availability = await Recognition.available({
              langs: [candidate],
              processLocally: true,
            });
          } catch {
            // A failed local capability check should not block the browser's
            // regular speech recognition service.
            break;
          }
          if (availability === "available") {
            selectedLocale = candidate;
            canRunLocally = true;
            break;
          }
          if (
            (availability === "downloadable" ||
              availability === "downloading") &&
            Recognition.install
          ) {
            setDictationStatus(
              `Preparing the ${candidate} language pack on this device…`,
            );
            try {
              const installed = await Recognition.install({
                langs: [candidate],
                processLocally: true,
              });
              if (installed) {
                selectedLocale = candidate;
                canRunLocally = true;
                break;
              }
            } catch {
              // Keep going; the browser may still provide its regular
              // speech recognition service without a local language pack.
            }
          }
          if (requestId !== dictationAttemptRef.current) return;
        }

        if (selectedLocale) {
          locale = selectedLocale;
        } else {
          setDictationStatus(
            "No local language pack found. Using your browser’s speech service; audio may be processed online…",
          );
        }
      }

      if (requestId !== dictationAttemptRef.current) return;
      const recognition = new Recognition();

      recognition.lang = locale;
      recognition.continuous = true;
      recognition.interimResults = true;
      if (canRunLocally && "processLocally" in recognition) {
        recognition.processLocally = true;
      }
      dictationBaseRef.current = (form.getValues(field) ?? "").trimEnd();
      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        const transcript = Array.from(event.results)
          .map((result) => result[0]?.transcript ?? "")
          .join("")
          .trim();
        const base = dictationBaseRef.current;
        form.setValue(field, [base, transcript].filter(Boolean).join(" "), {
          shouldDirty: true,
          shouldValidate: true,
        });
      };
      recognition.onerror = (event) => {
        if (
          recognitionRef.current !== recognition ||
          event.error === "aborted"
        ) {
          return;
        }
        const messages: Record<string, string> = {
          "not-allowed": "Allow microphone access in your browser to dictate.",
          "service-not-allowed":
            "The browser speech recognition service is unavailable right now. Check your connection and try again.",
          "language-not-supported": `Speech recognition does not support ${recognition.lang} in this browser.`,
          "no-speech": "No speech was detected. Try again when you are ready.",
        };
        showToast(
          messages[event.error] ?? "Could not start speech dictation.",
          { variant: "error" },
        );
        recognitionRef.current = null;
        setDictatingField(null);
        setDictationStatus(null);
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          setDictatingField(null);
          setDictationStatus(null);
        }
      };

      recognitionRef.current = recognition;
      setDictationStatus(
        canRunLocally
          ? `Listening on this device in ${locale}…`
          : `Listening with browser speech recognition in ${locale}… Audio may be processed online.`,
      );
      recognition.start();
    } catch (error) {
      if (requestId !== dictationAttemptRef.current) return;
      setDictatingField(null);
      setDictationStatus(null);
      showToast(
        error instanceof Error
          ? error.message
          : "Could not prepare speech recognition.",
        { variant: "error" },
      );
    }
  };

  const selectedAssignees =
    useWatch({ control: form.control, name: "assignee_ids" }) ?? [];

  const toggleAssignee = (uid: string) => {
    const current = form.getValues("assignee_ids");
    if (current.includes(uid)) {
      form.setValue(
        "assignee_ids",
        current.filter((id) => id !== uid),
      );
    } else {
      form.setValue("assignee_ids", [...current, uid]);
    }
  };

  const onSubmit = async (values: FormValues) => {
    const tags = (values.tags_raw ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const res = await createTaskAction({
        title: values.title,
        description: values.description || null,
        priority: values.priority as TaskPriority,
        status: values.status as TaskStatus,
        due_date: values.due_date || null,
        estimated_hours: values.estimated_hours,
        project_id: values.project_id || null,
        linked_task_id: values.linked_task_id || null,
        assignee_ids: values.assignee_ids,
        tags,
      });

      if (!res.ok) {
        showToast(res.error, { variant: "error" });
        return;
      }

      const failedUploads: string[] = [];
      if (attachments.length > 0) {
        setUploadProgress({ completed: 0, total: attachments.length });
        for (const [index, file] of attachments.entries()) {
          try {
            await uploadTaskAttachment(res.data.id, file);
          } catch {
            failedUploads.push(file.name);
          } finally {
            setUploadProgress({
              completed: index + 1,
              total: attachments.length,
            });
          }
        }
      }

      if (res.data.linkWarning) {
        showToast(
          `Created ${res.data.task_key}, but could not link task: ${res.data.linkWarning}`,
          { variant: "error", durationMs: 7000 },
        );
      } else if (failedUploads.length === 0) {
        showToast(
          attachments.length
            ? `Created ${res.data.task_key} with ${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`
            : `Created ${res.data.task_key}`,
        );
      } else {
        showToast(
          `${res.data.task_key} was created, but ${failedUploads.length} attachment${failedUploads.length === 1 ? "" : "s"} failed to upload. Open the task to retry.`,
          { variant: "error", durationMs: 7000 },
        );
      }
      setAttachments([]);
      setUploadProgress(null);
      onCreated();
      onClose();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not create this task.",
        { variant: "error" },
      );
    } finally {
      setUploadProgress(null);
    }
  };

  const handleAttachmentSelection = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS - attachments.length;
    const accepted: File[] = [];
    for (const file of selectedFiles) {
      const validationError = validateAttachmentFile(file);
      if (validationError) {
        showToast(validationError, { variant: "error" });
      } else if (attachments.length + accepted.length >= MAX_ATTACHMENTS) {
        showToast(`You can attach up to ${MAX_ATTACHMENTS} files per task.`, {
          variant: "error",
        });
        break;
      } else {
        accepted.push(file);
      }
    }
    if (remainingSlots > 0 && accepted.length > 0) {
      setAttachments((current) => [...current, ...accepted]);
    }
  };

  const handleClose = () => {
    setAttachments([]);
    setUploadProgress(null);
    stopDictation();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Create new task"
      titleId="new-task-modal-title"
    >
      <form
        onSubmit={(e) => {
          void form.handleSubmit(onSubmit)(e);
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-title" className="font-body text-label-md">
            Task title
          </label>
          <div className="relative">
            <input
              id="new-title"
              type="text"
              autoFocus
              placeholder="e.g., Finalize Q4 security audit report"
              {...form.register("title")}
              className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant pl-3 pr-12 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <span className="absolute right-1 top-1/2 -translate-y-1/2">
              <DictationButton
                active={dictatingField === "title"}
                onClick={() => toggleDictation("title")}
                fieldLabel="task title"
              />
            </span>
          </div>
          {form.formState.errors.title && (
            <p className="text-label-md text-danger">
              {form.formState.errors.title.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-desc" className="font-body text-label-md">
            Description
          </label>
          <div className="relative">
            <textarea
              id="new-desc"
              rows={2}
              placeholder="Add context, acceptance criteria, or links..."
              {...form.register("description")}
              className="w-full rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 pr-12 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            <span className="absolute right-1 top-1">
              <DictationButton
                active={dictatingField === "description"}
                onClick={() => toggleDictation("description")}
                fieldLabel="task description"
              />
            </span>
          </div>
          {dictationStatus && (
            <p className="text-label-md text-light-primary dark:text-dark-primary" aria-live="polite">
              {dictationStatus} {dictatingField && `For ${dictatingField}.`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-priority" className="font-body text-label-md">
              Priority
            </label>
            <select
              id="new-priority"
              {...form.register("priority")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-status" className="font-body text-label-md">
              Status
            </label>
            <select
              id="new-status"
              {...form.register("status")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="in_review">In Review</option>
              <option value="blocked">Blocked</option>
              <option value="done">Done</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-project" className="font-body text-label-md">
              Project
            </label>
            <select
              id="new-project"
              {...form.register("project_id")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="">General</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-due" className="font-body text-label-md">
              Due date
            </label>
            <input
              id="new-due"
              type="date"
              {...form.register("due_date")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-linked-task" className="font-body text-label-md">
              Linked task
            </label>
            <select
              id="new-linked-task"
              {...form.register("linked_task_id")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="">None</option>
              {linkableTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.task_key} — {t.title}
                  {t.is_group ? " (Supertask)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-est" className="font-body text-label-md">
              Estimated hours
            </label>
            <input
              id="new-est"
              type="number"
              min={0}
              step="0.5"
              {...form.register("estimated_hours")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-body text-label-md">Assignees</span>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
            {users.map((u) => {
              const active = selectedAssignees.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => toggleAssignee(u.id)}
                  className={`px-2.5 py-1 rounded-full text-label-md border transition-colors cursor-pointer ${
                    active
                      ? "bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container"
                      : "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  {u.full_name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-body text-label-md">Attachments</p>
              <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Images and documents · up to {getMaxDocumentUploadMb()} MB each · {MAX_ATTACHMENTS} files max
              </p>
            </div>
            <label
              htmlFor="new-task-attachments"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
              <span>Add files</span>
            </label>
            <input
              id="new-task-attachments"
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT_ATTR}
              onChange={handleAttachmentSelection}
              className="sr-only"
            />
          </div>

          {attachments.length > 0 && (
            <ul className="flex max-h-36 flex-col gap-1.5 overflow-y-auto rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-2">
              {attachments.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                  className="flex min-w-0 items-center gap-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-2.5 py-2"
                >
                  {isImageFile(file.type, file.name) ? (
                    <ImageIcon
                      className="h-4 w-4 shrink-0 text-light-primary dark:text-dark-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <FileText
                      className="h-4 w-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-body-sm">
                    {file.name}
                  </span>
                  <span className="shrink-0 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {formatBytes(file.size)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((current) =>
                        current.filter((_, currentIndex) => currentIndex !== index),
                      )
                    }
                    aria-label={`Remove ${file.name}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-danger dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {uploadProgress && (
            <p className="text-label-md text-light-primary dark:text-dark-primary" aria-live="polite">
              Uploading attachments {uploadProgress.completed}/
              {uploadProgress.total}…
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-tags" className="font-body text-label-md">
            Tags (comma-separated)
          </label>
          <input
            id="new-tags"
            type="text"
            placeholder="api, q4-launch, frontend"
            {...form.register("tags_raw")}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            variant="ghost"
            onClick={handleClose}
            disabled={form.formState.isSubmitting}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting
              ? uploadProgress
                ? `Uploading ${uploadProgress.completed}/${uploadProgress.total}…`
                : "Creating..."
              : "Create task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
