"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { workspaceSettingsSchema } from "@/lib/validations/role";
import type { ActionResult } from "./tasks";

export async function updateWorkspaceSettingsAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug !== "admin") {
    return { ok: false, error: "Only Admins can update workspace settings." };
  }

  const parsed = workspaceSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("workspace_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("workspace_settings")
      .update(parsed.data)
      .eq("id", existing.id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase
      .from("workspace_settings")
      .insert(parsed.data);
    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}
