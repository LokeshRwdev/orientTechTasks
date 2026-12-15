"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  createWorkNoteSchema,
  updateWorkNoteSchema,
  workNoteIdSchema,
} from "@/lib/validations/work-note";
import type { ActionResult } from "@/actions/tasks";

function revalidateNotes() {
  revalidatePath("/notes");
}

export async function createWorkNoteAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireAuth();
  const parsed = createWorkNoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid note." };
  }

  const supabase = await createClient();
  if (parsed.data.task_id) {
    const { data: task, error } = await supabase
      .from("tasks")
      .select("id")
      .eq("id", parsed.data.task_id)
      .eq("archived", false)
      .neq("status", "done")
      .maybeSingle();
    if (error || !task) {
      return { ok: false, error: "Choose an unfinished task you can access." };
    }
  }

  const { data, error } = await supabase
    .from("work_notes")
    .insert({
      owner_id: ctx.userId,
      title: parsed.data.title?.trim() || null,
      content: parsed.data.content,
      task_id: parsed.data.task_id || null,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not save this note." };
  }

  revalidateNotes();
  return { ok: true, data };
}

export async function updateWorkNoteAction(input: unknown): Promise<ActionResult> {
  await requireAuth();
  const parsed = updateWorkNoteSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid note." };
  }

  const supabase = await createClient();
  const { data: current, error: currentError } = await supabase
    .from("work_notes")
    .select("id, task_id")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (currentError || !current) {
    return { ok: false, error: "This note is unavailable." };
  }

  if (parsed.data.task_id && parsed.data.task_id !== current.task_id) {
    const { data: task, error } = await supabase
      .from("tasks")
      .select("id")
      .eq("id", parsed.data.task_id)
      .eq("archived", false)
      .neq("status", "done")
      .maybeSingle();
    if (error || !task) {
      return { ok: false, error: "Choose an unfinished task you can access." };
    }
  }

  const { data, error } = await supabase
    .from("work_notes")
    .update({
      title: parsed.data.title?.trim() || null,
      content: parsed.data.content,
      task_id: parsed.data.task_id || null,
    })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Could not update this note." };
  }

  revalidateNotes();
  return { ok: true, data: undefined };
}

export async function deleteWorkNoteAction(input: unknown): Promise<ActionResult> {
  await requireAuth();
  const parsed = workNoteIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid note." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_notes")
    .delete()
    .eq("id", parsed.data)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "This note is unavailable." };
  }

  revalidateNotes();
  return { ok: true, data: undefined };
}
