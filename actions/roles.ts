"use server";

import { revalidatePath } from "next/cache";
import { canManageRoles, requireAuth } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  createRoleSchema,
  updateRolePermissionsSchema,
} from "@/lib/validations/role";
import type { ActionResult } from "./tasks";

export async function createRoleAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireAuth();
  if (!canManageRoles(ctx)) {
    return { ok: false, error: "Only Admins can create custom roles." };
  }

  const parsed = createRoleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid role." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("roles")
    .insert({
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description,
      permissions: parsed.data.permissions,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Failed to create role." };
  }

  revalidatePath("/roles");
  revalidatePath("/people");
  return { ok: true, data };
}

export async function updateRolePermissionsAction(input: unknown): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (!canManageRoles(ctx)) {
    return { ok: false, error: "Only Admins can modify role permissions." };
  }

  const parsed = updateRolePermissionsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid permissions payload." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("roles")
    .update({ permissions: parsed.data.permissions })
    .eq("id", parsed.data.role_id);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/roles");
  return { ok: true, data: undefined };
}
