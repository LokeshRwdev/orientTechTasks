import { z } from "zod";

export const taskStatusEnum = z.enum([
  "todo",
  "in_progress",
  "in_review",
  "blocked",
  "done",
]);

export const taskPriorityEnum = z.enum(["low", "medium", "high", "urgent"]);

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(180),
  description: z.string().trim().max(4000).optional().nullable(),
  priority: taskPriorityEnum.default("medium"),
  status: taskStatusEnum.default("todo"),
  start_date: z.string().optional().nullable(),
  due_date: z.string().optional().nullable(),
  estimated_hours: z.coerce.number().min(0).max(1000).default(4),
  project_id: z.string().uuid().optional().nullable(),
  responsibility_id: z.string().uuid().optional().nullable(),
  reviewer_id: z.string().uuid().optional().nullable(),
  assignee_ids: z.array(z.string().uuid()).default([]),
  tags: z.array(z.string().trim().min(1).max(32)).default([]),
});

export const updateTaskSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  priority: taskPriorityEnum.optional(),
  status: taskStatusEnum.optional(),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  start_date: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  estimated_hours: z.coerce.number().min(0).max(1000).optional(),
  project_id: z.string().uuid().nullable().optional(),
  responsibility_id: z.string().uuid().nullable().optional(),
  reviewer_id: z.string().uuid().nullable().optional(),
  archived: z.boolean().optional(),
});

export const subtaskCreateSchema = z.object({
  task_id: z.string().uuid(),
  title: z.string().trim().min(1, "Subtask title is required").max(200),
});

export const subtaskToggleSchema = z.object({
  id: z.string().uuid(),
  task_id: z.string().uuid(),
  is_done: z.boolean(),
});

export const commentCreateSchema = z.object({
  task_id: z.string().uuid(),
  body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const assigneesSchema = z.object({
  task_id: z.string().uuid(),
  user_id: z.string().uuid(),
});
