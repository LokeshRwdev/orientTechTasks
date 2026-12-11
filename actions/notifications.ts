"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./tasks";

export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  const ctx = await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", ctx.userId);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return { ok: true, data: undefined };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const ctx = await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard");
  revalidatePath("/tasks");
  return { ok: true, data: undefined };
}
