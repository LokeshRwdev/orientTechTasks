"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { decryptNoteLinkToken, encryptNoteLinkToken } from "@/lib/note-public-links";
import { postgresUuidSchema } from "@/lib/validations/uuid";
import type { ActionResult } from "@/actions/tasks";

async function canShareTask(taskId: string) {
  const ctx = await requireAuth();
  if (ctx.roleSlug === "viewer") return false;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("can_access_task", { target_task_id: taskId });
  return !error && data === true;
}

export async function createTaskPublicLinkAction(input: unknown): Promise<ActionResult<{ token: string }>> {
  const ctx = await requireAuth();
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid task." };
  if (!(await canShareTask(parsed.data))) return { ok: false, error: "You do not have permission to share this task." };

  const supabase = await createClient();
  const { data: task } = await supabase.from("tasks").select("id, archived").eq("id", parsed.data).maybeSingle();
  if (!task || task.archived) return { ok: false, error: "This task is unavailable for sharing." };

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { error } = await supabase.from("task_public_links").upsert({
    task_id: task.id,
    token_hash: tokenHash,
    token_ciphertext: encryptNoteLinkToken(token),
    created_by: ctx.userId,
  }, { onConflict: "task_id" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${task.id}`);
  return { ok: true, data: { token } };
}

export async function getTaskPublicLinkAction(input: unknown): Promise<ActionResult<{ token: string } | null>> {
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid task." };
  if (!(await canShareTask(parsed.data))) return { ok: false, error: "You do not have permission to access this task link." };

  const supabase = await createClient();
  const { data: link, error } = await supabase
    .from("task_public_links")
    .select("token_ciphertext")
    .eq("task_id", parsed.data)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!link) return { ok: true, data: null };
  if (!link.token_ciphertext) {
    return { ok: false, error: "This link needs to be refreshed once before it can be reused." };
  }
  try {
    return { ok: true, data: { token: decryptNoteLinkToken(link.token_ciphertext) } };
  } catch {
    return { ok: false, error: "Could not unlock this public link. Create a replacement link." };
  }
}

export async function revokeTaskPublicLinkAction(input: unknown): Promise<ActionResult> {
  const parsed = postgresUuidSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid task." };
  if (!(await canShareTask(parsed.data))) return { ok: false, error: "You do not have permission to revoke this task link." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_public_links")
    .delete()
    .eq("task_id", parsed.data)
    .select("task_id")
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "No active share link was found." };
  revalidatePath("/tasks");
  revalidatePath(`/tasks/${parsed.data}`);
  return { ok: true, data: undefined };
}
