import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";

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
  project_id: postgresUuidSchema.optional().nullable(),
  responsibility_id: postgresUuidSchema.optional().nullable(),
  linked_task_id: postgresUuidSchema.optional().nullable(),
  reviewer_id: postgresUuidSchema.optional().nullable(),
  assignee_ids: z.array(postgresUuidSchema).default([]),
  tags: z.array(z.string().trim().min(1).max(32)).default([]),
});

export const updateTaskSchema = z.object({
  id: postgresUuidSchema,
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  priority: taskPriorityEnum.optional(),
  status: taskStatusEnum.optional(),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  start_date: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  estimated_hours: z.coerce.number().min(0).max(1000).optional(),
  project_id: postgresUuidSchema.nullable().optional(),
  responsibility_id: postgresUuidSchema.nullable().optional(),
  reviewer_id: postgresUuidSchema.nullable().optional(),
  archived: z.boolean().optional(),
});

export const createTaskGroupSchema = z.object({
  title: z.string().trim().min(2, "Supertask title must be at least 2 characters").max(180),
  description: z.string().trim().max(4000).optional().nullable(),
  task_ids: z.array(postgresUuidSchema).min(2, "Choose at least two tasks to group").max(50),
});

export const taskGroupMemberSchema = z.object({
  group_id: postgresUuidSchema,
  task_id: postgresUuidSchema,
});

export const taskGroupStatusSchema = z.object({
  group_id: postgresUuidSchema,
  status: taskStatusEnum,
});

export const subtaskCreateSchema = z.object({
  task_id: postgresUuidSchema,
  title: z.string().trim().min(1, "Subtask title is required").max(200),
});

export const subtaskToggleSchema = z.object({
  id: postgresUuidSchema,
  task_id: postgresUuidSchema,
  is_done: z.boolean(),
});

export const commentCreateSchema = z.object({
  task_id: postgresUuidSchema,
  body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const assigneesSchema = z.object({
  task_id: postgresUuidSchema,
  user_id: postgresUuidSchema,
});
