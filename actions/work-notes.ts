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
import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";
import { createHash, randomBytes } from "node:crypto";
import { decryptNoteLinkToken, encryptNoteLinkToken } from "@/lib/note-public-links";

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
  const { data: attachments } = await supabase
    .from("work_note_attachments")
    .select("file_path")
    .eq("note_id", parsed.data);
  const paths = (attachments ?? []).map((attachment) => attachment.file_path);
  if (paths.length) {
    const { error: storageError } = await supabase.storage
      .from("work-note-attachments")
      .remove(paths);
    if (storageError) {
      return { ok: false, error: `Could not remove note files: ${storageError.message}` };
    }
  }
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

const updateSharesSchema = z.object({
  note_id: postgresUuidSchema,
  user_ids: z.array(postgresUuidSchema).max(200),
});

export async function updateWorkNoteSharesAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = updateSharesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid note sharing selection." };

  const supabase = await createClient();
  const { data: note } = await supabase
    .from("work_notes")
    .select("id")
    .eq("id", parsed.data.note_id)
    .eq("owner_id", ctx.userId)
    .maybeSingle();
  if (!note) return { ok: false, error: "Only the note owner can change sharing." };

  const userIds = [...new Set(parsed.data.user_ids)].filter((id) => id !== ctx.userId);
  if (userIds.length) {
    const { data: members, error: memberError } = await supabase
      .from("profiles")
      .select("id")
      .in("id", userIds);
    if (memberError || members?.length !== userIds.length) {
      return { ok: false, error: "One or more selected people are not in this workspace." };
    }
  }

  const { data: current, error: currentError } = await supabase
    .from("work_note_shares")
    .select("user_id")
    .eq("note_id", note.id);
  if (currentError) return { ok: false, error: currentError.message };
  const currentIds = new Set((current ?? []).map((share) => share.user_id));
  const nextIds = new Set(userIds);
  const toAdd = userIds.filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !nextIds.has(id));

  if (toAdd.length) {
    const { error } = await supabase.from("work_note_shares").insert(
      toAdd.map((user_id) => ({ note_id: note.id, user_id, shared_by: ctx.userId })),
    );
    if (error) return { ok: false, error: error.message };
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("work_note_shares")
      .delete()
      .eq("note_id", note.id)
      .in("user_id", toRemove);
    if (error) return { ok: false, error: error.message };
  }

  revalidateNotes();
  return { ok: true, data: undefined };
}

export async function deleteWorkNoteAttachmentAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid attachment." };
  const supabase = await createClient();
  const { data: attachment } = await supabase
    .from("work_note_attachments")
    .select("id, note_id, file_path")
    .eq("id", parsed.data)
    .maybeSingle();
  if (!attachment) return { ok: false, error: "This file is unavailable." };
  const { data: note } = await supabase
    .from("work_notes")
    .select("id")
    .eq("id", attachment.note_id)
    .eq("owner_id", ctx.userId)
    .maybeSingle();
  if (!note) return { ok: false, error: "Only the note owner can remove files." };

  const { error: storageError } = await supabase.storage
    .from("work-note-attachments")
    .remove([attachment.file_path]);
  if (storageError) return { ok: false, error: storageError.message };
  const { error } = await supabase.from("work_note_attachments").delete().eq("id", attachment.id);
  if (error) return { ok: false, error: error.message };
  revalidateNotes();
  return { ok: true, data: undefined };
}

export async function createWorkNotePublicLinkAction(input: unknown): Promise<ActionResult<{ token: string }>> {
  const ctx = await requireAuth();
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid note." };

  const supabase = await createClient();
  const { data: note } = await supabase
    .from("work_notes")
    .select("id")
    .eq("id", parsed.data)
    .eq("owner_id", ctx.userId)
    .maybeSingle();
  if (!note) return { ok: false, error: "Only the note owner can create a public link." };

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await supabase.from("work_note_public_links").upsert({
    note_id: note.id,
    token_hash: tokenHash,
    token_ciphertext: encryptNoteLinkToken(token),
    created_by: ctx.userId,
  }, { onConflict: "note_id" });
  if (error) return { ok: false, error: error.message };
  revalidateNotes();
  return { ok: true, data: { token } };
}

export async function getWorkNotePublicLinkAction(input: unknown): Promise<ActionResult<{ token: string } | null>> {
  const ctx = await requireAuth();
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid note." };
  const supabase = await createClient();
  const { data: note } = await supabase
    .from("work_notes")
    .select("id")
    .eq("id", parsed.data)
    .eq("owner_id", ctx.userId)
    .maybeSingle();
  if (!note) return { ok: false, error: "Only the note owner can access its public link." };

  const { data: link, error } = await supabase
    .from("work_note_public_links")
    .select("token_ciphertext")
    .eq("note_id", note.id)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!link) return { ok: true, data: null };
  if (!link.token_ciphertext) {
    return { ok: false, error: "This link predates secure link reuse. Create a replacement link once to continue sharing." };
  }

  try {
    return { ok: true, data: { token: decryptNoteLinkToken(link.token_ciphertext) } };
  } catch {
    return { ok: false, error: "Could not unlock this public link. Revoke it and create a replacement." };
  }
}

export async function revokeWorkNotePublicLinkAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid note." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_note_public_links")
    .delete()
    .eq("note_id", parsed.data)
    .eq("created_by", ctx.userId)
    .select("note_id")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "Only the link owner can revoke this public link." };
  revalidateNotes();
  return { ok: true, data: undefined };
}
