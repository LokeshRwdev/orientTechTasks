"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  createEventLogSchema,
  eventLogIdSchema,
  updateEventLogSchema,
} from "@/lib/validations/event-log";
import type { ActionResult } from "@/actions/tasks";

function revalidateEventPaths(eventLogId?: string) {
  revalidatePath("/events");
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  if (eventLogId) revalidatePath(`/events/${eventLogId}`);
}

async function getAccessibleTaskIds(taskIds: string[]) {
  if (taskIds.length === 0) return new Set<string>();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id")
    .in("id", taskIds);
  if (error) return null;
  return new Set((data ?? []).map((task) => task.id));
}

export async function createEventLogAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers have read-only access." };
  }

  const parsed = createEventLogSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid event details.",
    };
  }

  const taskIds = [...new Set(parsed.data.task_ids)];
  const accessibleTaskIds = await getAccessibleTaskIds(taskIds);
  if (!accessibleTaskIds || taskIds.some((id) => !accessibleTaskIds.has(id))) {
    return {
      ok: false,
      error: "One or more linked tasks are unavailable to your account.",
    };
  }

  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("event_logs")
    .insert({
      title: parsed.data.title,
      event_date: parsed.data.event_date,
      location: parsed.data.location || null,
      experience: parsed.data.experience || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();

  if (error || !event) {
    return { ok: false, error: error?.message ?? "Could not save the event." };
  }

  if (taskIds.length > 0) {
    const { error: linksError } = await supabase.from("event_log_tasks").insert(
      taskIds.map((task_id) => ({
        event_log_id: event.id,
        task_id,
        linked_by: ctx.userId,
      })),
    );
    if (linksError) {
      await supabase.from("event_logs").delete().eq("id", event.id);
      return { ok: false, error: linksError.message };
    }
  }

  revalidateEventPaths(event.id);
  return { ok: true, data: event };
}

export async function updateEventLogAction(
  input: unknown,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers have read-only access." };
  }
  const parsed = updateEventLogSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid event details.",
    };
  }

  const supabase = await createClient();
  const { data: currentLinks, error: currentLinksError } = await supabase
    .from("event_log_tasks")
    .select("task_id")
    .eq("event_log_id", parsed.data.id);
  if (currentLinksError) {
    return { ok: false, error: currentLinksError.message };
  }

  const currentTaskIds = (currentLinks ?? []).map((link) => link.task_id);
  const requestedTaskIds = [...new Set(parsed.data.task_ids)];
  const accessibleTaskIds = await getAccessibleTaskIds(
    [...new Set([...currentTaskIds, ...requestedTaskIds])],
  );
  if (!accessibleTaskIds) {
    return { ok: false, error: "Could not verify linked task access." };
  }

  const unknownTask = requestedTaskIds.find(
    (taskId) =>
      !accessibleTaskIds.has(taskId) && !currentTaskIds.includes(taskId),
  );
  if (unknownTask) {
    return {
      ok: false,
      error: "One or more linked tasks are unavailable to your account.",
    };
  }

  const desiredAccessibleIds = requestedTaskIds.filter((id) =>
    accessibleTaskIds.has(id),
  );
  const removeIds = currentTaskIds.filter(
    (id) => accessibleTaskIds.has(id) && !desiredAccessibleIds.includes(id),
  );
  const addIds = desiredAccessibleIds.filter((id) => !currentTaskIds.includes(id));

  const { data: updated, error: updateError } = await supabase
    .from("event_logs")
    .update({
      title: parsed.data.title,
      event_date: parsed.data.event_date,
      location: parsed.data.location || null,
      experience: parsed.data.experience || null,
    })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();
  if (updateError || !updated) {
    return {
      ok: false,
      error: updateError?.message ?? "You do not have permission to edit this event.",
    };
  }

  if (removeIds.length > 0) {
    const { error } = await supabase
      .from("event_log_tasks")
      .delete()
      .eq("event_log_id", updated.id)
      .in("task_id", removeIds);
    if (error) return { ok: false, error: error.message };
  }
  if (addIds.length > 0) {
    const { error } = await supabase.from("event_log_tasks").insert(
      addIds.map((task_id) => ({
        event_log_id: updated.id,
        task_id,
        linked_by: ctx.userId,
      })),
    );
    if (error) return { ok: false, error: error.message };
  }

  revalidateEventPaths(updated.id);
  return { ok: true, data: undefined };
}

export async function deleteEventLogAction(
  eventLogId: string,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") {
    return { ok: false, error: "Viewers have read-only access." };
  }
  const parsedId = eventLogIdSchema.safeParse(eventLogId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event." };
  }

  const supabase = await createClient();
  const { data: attachments, error: attachmentQueryError } = await supabase
    .from("event_log_attachments")
    .select("file_path")
    .eq("event_log_id", parsedId.data);
  if (attachmentQueryError) {
    return { ok: false, error: attachmentQueryError.message };
  }

  const filePaths = (attachments ?? []).map((attachment) => attachment.file_path);
  if (filePaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from("event-attachments")
      .remove(filePaths);
    if (storageError) {
      return { ok: false, error: `Could not remove event files: ${storageError.message}` };
    }
  }

  const { data: deleted, error } = await supabase
    .from("event_logs")
    .delete()
    .eq("id", parsedId.data)
    .select("id")
    .maybeSingle();
  if (error || !deleted) {
    return {
      ok: false,
      error: error?.message ?? "You do not have permission to delete this event.",
    };
  }

  revalidateEventPaths(parsedId.data);
  return { ok: true, data: undefined };
}
