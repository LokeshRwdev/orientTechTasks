"use server";

import { revalidatePath } from "next/cache";
import { canCreateOrAssignTasks, requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  assigneesSchema,
  commentCreateSchema,
  createTaskSchema,
  subtaskCreateSchema,
  subtaskToggleSchema,
  updateTaskSchema,
} from "@/lib/validations/task";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function revalidateTaskPaths(taskId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  revalidatePath("/people");
  if (taskId) revalidatePath(`/tasks/${taskId}`);
}

export async function createTaskAction(input: unknown): Promise<ActionResult<{ id: string; task_key: string }>> {
  const ctx = await requireAuth();
  if (!canCreateOrAssignTasks(ctx)) {
    return { ok: false, error: "Viewers have read-only access and cannot create tasks." };
  }

  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task payload." };
  }

  const v = parsed.data;
  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      title: v.title,
      description: v.description || null,
      priority: v.priority,
      status: v.status,
      progress: v.status === "done" ? 100 : 0,
      start_date: v.start_date || new Date().toISOString().slice(0, 10),
      due_date: v.due_date || null,
      estimated_hours: v.estimated_hours,
      project_id: v.project_id || null,
      responsibility_id: v.responsibility_id || null,
      reviewer_id: v.reviewer_id || null,
      created_by: ctx.userId,
    })
    .select("id, task_key")
    .single();

  if (error || !created) {
    return { ok: false, error: error?.message ?? "Failed to create task." };
  }

  if (v.assignee_ids.length > 0) {
    await supabase.from("task_assignees").insert(
      v.assignee_ids.map((user_id) => ({
        task_id: created.id,
        user_id,
      })),
    );
  }

  if (v.tags.length > 0) {
    for (const rawTag of v.tags) {
      const name = rawTag.toLowerCase().trim();
      if (!name) continue;
      const { data: tagRow } = await supabase
        .from("tags")
        .upsert({ name }, { onConflict: "name" })
        .select("id")
        .single();
      if (tagRow) {
        await supabase
          .from("task_tags")
          .upsert({ task_id: created.id, tag_id: tagRow.id });
      }
    }
  }

  revalidateTaskPaths(created.id);
  return { ok: true, data: created };
}

export async function updateTaskAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot modify tasks." };
  }

  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid task update." };
  }

  const { id, ...fields } = parsed.data;
  const supabase = await createClient();

  const { error } = await supabase
    .from("tasks")
    .update(fields)
    .eq("id", id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateTaskPaths(id);
  return { ok: true, data: undefined };
}

export async function duplicateTaskAction(taskId: string): Promise<ActionResult<{ id: string; task_key: string }>> {
  const ctx = await requireAuth();
  if (!canCreateOrAssignTasks(ctx)) {
    return { ok: false, error: "Viewers cannot duplicate tasks." };
  }

  const supabase = await createClient();
  const { data: orig, error: fetchErr } = await supabase
    .from("tasks")
    .select(
      `
      title, description, priority, status, start_date, due_date, estimated_hours, project_id, responsibility_id, reviewer_id,
      task_assignees(user_id),
      subtasks(title, position),
      task_tags(tag_id)
    `,
    )
    .eq("id", taskId)
    .single();

  if (fetchErr || !orig) {
    return { ok: false, error: fetchErr?.message ?? "Task not found." };
  }

  const { data: copy, error: insertErr } = await supabase
    .from("tasks")
    .insert({
      title: `${orig.title} (Copy)`,
      description: orig.description,
      priority: orig.priority,
      status: orig.status === "done" ? "todo" : orig.status,
      start_date: orig.start_date,
      due_date: orig.due_date,
      estimated_hours: orig.estimated_hours,
      project_id: orig.project_id,
      responsibility_id: orig.responsibility_id,
      reviewer_id: orig.reviewer_id,
      created_by: ctx.userId,
    })
    .select("id, task_key")
    .single();

  if (insertErr || !copy) {
    return { ok: false, error: insertErr?.message ?? "Failed to duplicate task." };
  }

  if (Array.isArray(orig.task_assignees) && orig.task_assignees.length > 0) {
    await supabase.from("task_assignees").insert(
      orig.task_assignees.map((a) => ({ task_id: copy.id, user_id: a.user_id })),
    );
  }

  if (Array.isArray(orig.subtasks) && orig.subtasks.length > 0) {
    await supabase.from("subtasks").insert(
      orig.subtasks.map((s) => ({
        task_id: copy.id,
        title: s.title,
        is_done: false,
        position: s.position,
      })),
    );
  }

  if (Array.isArray(orig.task_tags) && orig.task_tags.length > 0) {
    await supabase.from("task_tags").insert(
      orig.task_tags.map((tt) => ({ task_id: copy.id, tag_id: tt.tag_id })),
    );
  }

  revalidateTaskPaths(copy.id);
  return { ok: true, data: copy };
}

export async function deleteTaskAction(taskId: string): Promise<ActionResult<{ task_key: string }>> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot delete tasks." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("tasks")
    .select("task_key")
    .eq("id", taskId)
    .single();

  const { error } = await supabase.from("tasks").delete().eq("id", taskId);
  if (error) {
    return { ok: false, error: error.message };
  }

  revalidateTaskPaths();
  return { ok: true, data: { task_key: existing?.task_key ?? "Task" } };
}

export async function toggleAssigneeAction(input: unknown): Promise<ActionResult<{ assigned: boolean }>> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot modify assignees." };
  }

  const parsed = assigneesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid assignee request." };
  }

  const { task_id, user_id } = parsed.data;
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from("task_assignees")
    .select("task_id")
    .eq("task_id", task_id)
    .eq("user_id", user_id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("task_assignees")
      .delete()
      .eq("task_id", task_id)
      .eq("user_id", user_id);
    if (error) return { ok: false, error: error.message };
    revalidateTaskPaths(task_id);
    return { ok: true, data: { assigned: false } };
  } else {
    const { error } = await supabase
      .from("task_assignees")
      .insert({ task_id, user_id });
    if (error) return { ok: false, error: error.message };
    revalidateTaskPaths(task_id);
    return { ok: true, data: { assigned: true } };
  }
}

export async function addSubtaskAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot add subtasks." };
  }

  const parsed = subtaskCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid subtask." };
  }

  const supabase = await createClient();
  const { count } = await supabase
    .from("subtasks")
    .select("id", { count: "exact", head: true })
    .eq("task_id", parsed.data.task_id);

  const { error } = await supabase.from("subtasks").insert({
    task_id: parsed.data.task_id,
    title: parsed.data.title,
    position: (count ?? 0) + 1,
  });

  if (error) return { ok: false, error: error.message };

  await supabase.from("activity_logs").insert({
    task_id: parsed.data.task_id,
    user_id: ctx.userId,
    action: "added subtask",
    to_value: parsed.data.title,
  });

  revalidateTaskPaths(parsed.data.task_id);
  return { ok: true, data: undefined };
}

export async function toggleSubtaskAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot update subtasks." };
  }

  const parsed = subtaskToggleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid subtask update." };
  }

  const supabase = await createClient();
  const { data: sub, error } = await supabase
    .from("subtasks")
    .update({ is_done: parsed.data.is_done })
    .eq("id", parsed.data.id)
    .select("title")
    .single();

  if (error) return { ok: false, error: error.message };

  await supabase.from("activity_logs").insert({
    task_id: parsed.data.task_id,
    user_id: ctx.userId,
    action: parsed.data.is_done ? "completed subtask" : "reopened subtask",
    to_value: sub?.title ?? null,
  });

  revalidateTaskPaths(parsed.data.task_id);
  return { ok: true, data: undefined };
}

export async function addCommentAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot post comments." };
  }

  const parsed = commentCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid comment." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({
    task_id: parsed.data.task_id,
    user_id: ctx.userId,
    body: parsed.data.body,
  });

  if (error) return { ok: false, error: error.message };

  await supabase.from("activity_logs").insert({
    task_id: parsed.data.task_id,
    user_id: ctx.userId,
    action: "posted a comment",
  });

  revalidateTaskPaths(parsed.data.task_id);
  return { ok: true, data: undefined };
}

export async function toggleTimerAction(taskId: string): Promise<ActionResult<{ running: boolean }>> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers cannot log time." };
  }

  const supabase = await createClient();
  const { data: activeEntry } = await supabase
    .from("time_entries")
    .select("id")
    .eq("task_id", taskId)
    .eq("user_id", ctx.userId)
    .is("ended_at", null)
    .maybeSingle();

  if (activeEntry) {
    const { error } = await supabase
      .from("time_entries")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", activeEntry.id);
    if (error) return { ok: false, error: error.message };
    revalidateTaskPaths(taskId);
    return { ok: true, data: { running: false } };
  }

  const { error } = await supabase.from("time_entries").insert({
    task_id: taskId,
    user_id: ctx.userId,
    started_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: error.message };

  revalidateTaskPaths(taskId);
  return { ok: true, data: { running: true } };
}
