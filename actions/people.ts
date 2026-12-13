"use server";

import { revalidatePath } from "next/cache";
import { canManageDuties, canManageUsers, requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createMemberSchema,
  responsibilitySchema,
  updateMemberSchema,
  updateProfilePhoneSchema,
} from "@/lib/validations/person";
import { resetPasswordSchema } from "@/lib/validations/auth";
import type { Database } from "@/types/database";
import type { ActionResult } from "./tasks";

export async function createMemberAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireAuth();
  if (!canManageUsers(ctx)) {
    return {
      ok: false,
      error: "Only Admins and Managers can add team members.",
    };
  }

  const parsed = createMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member details.",
    };
  }

  const v = parsed.data;

  try {
    const admin = createAdminClient();
    const supabase = await createClient();

    const { data: roleRow } = await supabase
      .from("roles")
      .select("id, slug")
      .eq("id", v.role_id)
      .single();

    if (!roleRow) {
      return { ok: false, error: "Selected role does not exist." };
    }

    // Only Admins can invite/assign another Admin
    if (roleRow.slug === "admin" && ctx.roleSlug !== "admin") {
      return { ok: false, error: "Only Admins can assign the Admin role." };
    }

    let userId: string | undefined;

    if (v.send_invite && !v.initial_password) {
      const { data: invited, error: inviteErr } =
        await admin.auth.admin.inviteUserByEmail(v.email, {
          data: {
            full_name: v.full_name,
            role_id: v.role_id,
            role_slug: roleRow.slug,
            department: v.department ?? undefined,
            phone: v.phone ?? undefined,
          },
        });
      if (inviteErr || !invited.user) {
        return {
          ok: false,
          error: inviteErr?.message ?? "Failed to invite user.",
        };
      }
      userId = invited.user.id;
    } else {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email: v.email,
          password:
            v.initial_password ||
            `OTgrip-${crypto.randomUUID().slice(0, 12)}!`,
          email_confirm: true,
          user_metadata: {
            full_name: v.full_name,
            role_id: v.role_id,
            role_slug: roleRow.slug,
            department: v.department ?? undefined,
            phone: v.phone ?? undefined,
          },
        });
      if (createErr || !created.user) {
        return {
          ok: false,
          error: createErr?.message ?? "Failed to create user account.",
        };
      }
      userId = created.user.id;
    }

    const { error: profileErr } = await admin.from("profiles").upsert({
      id: userId,
      full_name: v.full_name,
      email: v.email,
      department: v.department || null,
      phone: v.phone || null,
      role_id: v.role_id,
      manager_id:
        v.manager_id || (ctx.roleSlug === "manager" ? ctx.userId : null),
      status: v.status,
      joined_on: v.joined_on || new Date().toISOString().slice(0, 10),
      capacity_limit: v.capacity_limit,
    });

    if (profileErr) {
      return { ok: false, error: profileErr.message };
    }

    revalidatePath("/people");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: userId } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Server-side admin invite failed. Check SUPABASE_SECRET_KEY (or the legacy SUPABASE_SERVICE_ROLE_KEY).",
    };
  }
}

export async function updateMemberAction(
  input: unknown,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = updateMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member update.",
    };
  }

  const v = parsed.data;
  const isSelf = v.id === ctx.userId;
  if (!isSelf && !canManageUsers(ctx)) {
    return {
      ok: false,
      error: "You do not have permission to edit this member.",
    };
  }

  const supabase = await createClient();
  const updatePayload: Database["public"]["Tables"]["profiles"]["Update"] = {
    full_name: v.full_name,
    department: v.department || null,
    phone: v.phone || null,
    capacity_limit: v.capacity_limit,
  };

  if (canManageUsers(ctx)) {
    const { data: targetRole, error: roleError } = await supabase
      .from("roles")
      .select("slug")
      .eq("id", v.role_id)
      .single();

    if (roleError || !targetRole) {
      return { ok: false, error: "Selected role does not exist." };
    }
    if (targetRole.slug === "admin" && ctx.roleSlug !== "admin") {
      return { ok: false, error: "Only Admins can assign the Admin role." };
    }

    updatePayload.role_id = v.role_id;
    updatePayload.status = v.status;
    updatePayload.manager_id = v.manager_id || null;
    if (v.joined_on) updatePayload.joined_on = v.joined_on;
  }

  const { error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", v.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/people");
  revalidatePath(`/people/${v.id}`);
  revalidatePath("/dashboard");
  return { ok: true, data: undefined };
}

export async function toggleMemberStatusAction(
  memberId: string,
  nextStatus: "active" | "inactive",
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (!canManageUsers(ctx)) {
    return {
      ok: false,
      error: "Only Admins and Managers can change member status.",
    };
  }
  if (memberId === ctx.userId) {
    return { ok: false, error: "You cannot deactivate your own account." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ status: nextStatus })
    .eq("id", memberId);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/people");
  revalidatePath(`/people/${memberId}`);
  return { ok: true, data: undefined };
}

export async function deleteMemberAction(
  memberId: string,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (ctx.roleSlug !== "admin") {
    return { ok: false, error: "Only Admins can permanently remove members." };
  }
  if (memberId === ctx.userId) {
    return { ok: false, error: "You cannot delete your own account." };
  }

  try {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.deleteUser(memberId);
    if (error) return { ok: false, error: error.message };

    revalidatePath("/people");
    revalidatePath("/dashboard");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to remove member.",
    };
  }
}

export async function addResponsibilityAction(
  input: unknown,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (!canManageDuties(ctx)) {
    return {
      ok: false,
      error: "You do not have permission to edit responsibilities.",
    };
  }

  const parsed = responsibilitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid responsibility.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("responsibilities").insert({
    title: parsed.data.title,
    description: parsed.data.description || null,
    role_id: parsed.data.role_id || null,
    user_id: parsed.data.user_id || null,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath("/roles");
  revalidatePath("/people");
  if (parsed.data.user_id) revalidatePath(`/people/${parsed.data.user_id}`);
  return { ok: true, data: undefined };
}

export async function deleteResponsibilityAction(
  responsibilityId: string,
  userId?: string | null,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  if (!canManageDuties(ctx)) {
    return {
      ok: false,
      error: "You do not have permission to remove responsibilities.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("responsibilities")
    .delete()
    .eq("id", responsibilityId);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/roles");
  revalidatePath("/people");
  if (userId) revalidatePath(`/people/${userId}`);
  return { ok: true, data: undefined };
}

export async function updateProfilePhoneAction(
  input: unknown,
): Promise<ActionResult> {
  const ctx = await requireAuth();
  const parsed = updateProfilePhoneSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid phone number.",
    };
  }

  const targetUserId = parsed.data.user_id ?? ctx.userId;
  if (targetUserId !== ctx.userId && !canManageUsers(ctx)) {
    return {
      ok: false,
      error: "You do not have permission to update this phone number.",
    };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ phone: parsed.data.phone || null })
    .eq("id", targetUserId)
    .select("id")
    .maybeSingle();

  if (error) return { ok: false, error: error.message };
  if (!updated) {
    return {
      ok: false,
      error: "Unable to update phone number for this account.",
    };
  }

  revalidatePath("/settings");
  revalidatePath("/people");
  revalidatePath(`/people/${targetUserId}`);
  return { ok: true, data: undefined };
}

export async function updateOwnPasswordAction(
  input: unknown,
): Promise<ActionResult> {
  await requireAuth();
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid password.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) return { ok: false, error: error.message };

  return { ok: true, data: undefined };
}
