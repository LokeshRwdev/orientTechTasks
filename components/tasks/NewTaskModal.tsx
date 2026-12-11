"use client";

import React, { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Overlays";
import { Button } from "@/components/ui/Button";
import { createTaskAction } from "@/actions/tasks";
import { useToast } from "@/components/providers/ToastProvider";
import type {
  ProfileRecord,
  ProjectRecord,
  ResponsibilityRecord,
} from "@/types/cadences";
import type { TaskPriority, TaskStatus } from "@/types/database";

const formSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(180),
  description: z.string().trim().max(4000).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  status: z.enum(["todo", "in_progress", "in_review", "blocked", "done"]),
  due_date: z.string().optional(),
  estimated_hours: z.coerce.number().min(0).max(1000),
  project_id: z.string().optional(),
  responsibility_id: z.string().optional(),
  assignee_ids: z.array(z.string()),
  tags_raw: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface NewTaskModalProps {
  open: boolean;
  onClose: () => void;
  users: ProfileRecord[];
  projects: ProjectRecord[];
  responsibilities: ResponsibilityRecord[];
  defaultStatus?: TaskStatus;
  onCreated: () => void;
}

function getDefaultDueDate() {
  return new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
}

export function NewTaskModal({
  open,
  onClose,
  users,
  projects,
  responsibilities,
  defaultStatus = "todo",
  onCreated,
}: NewTaskModalProps) {
  const { showToast } = useToast();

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
      responsibility_id: "",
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
      responsibility_id: "",
      assignee_ids: users[0] ? [users[0].id] : [],
      tags_raw: "",
    });
  }, [open, defaultStatus, projects, users, form]);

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

    const res = await createTaskAction({
      title: values.title,
      description: values.description || null,
      priority: values.priority as TaskPriority,
      status: values.status as TaskStatus,
      due_date: values.due_date || null,
      estimated_hours: values.estimated_hours,
      project_id: values.project_id || null,
      responsibility_id: values.responsibility_id || null,
      assignee_ids: values.assignee_ids,
      tags,
    });

    if (!res.ok) {
      showToast(res.error, { variant: "error" });
      return;
    }

    showToast(`Created ${res.data.task_key}`);
    onCreated();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create new task"
      titleId="new-task-modal-title"
    >
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-title" className="font-body text-label-md">
            Task title
          </label>
          <input
            id="new-title"
            type="text"
            autoFocus
            placeholder="e.g., Finalize Q4 security audit report"
            {...form.register("title")}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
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
          <textarea
            id="new-desc"
            rows={2}
            placeholder="Add context, acceptance criteria, or links..."
            {...form.register("description")}
            className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary"
          />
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
            <label htmlFor="new-resp" className="font-body text-label-md">
              Linked responsibility
            </label>
            <select
              id="new-resp"
              {...form.register("responsibility_id")}
              className="rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md"
            >
              <option value="">None</option>
              {responsibilities.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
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
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Creating..." : "Create task"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
