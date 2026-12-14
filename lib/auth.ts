import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";
import type { PermissionKey, ProfileRecord } from "@/types/cadence";
import { getSupabasePublishableKey } from "@/lib/supabase/env";

export interface AuthContext {
  userId: string;
  email: string;
  profile: ProfileRecord;
  roleSlug: AppRole;
  permissions: PermissionKey[];
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  await io();
  await cookies();
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !getSupabasePublishableKey()) {
    return null;
  }

  const supabase = await createClient();
  // The proxy refreshes the session. Verify the refreshed access token locally
  // here instead of making another Auth server request for the same identity.
  const { data, error: claimsError } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (claimsError || typeof claims?.sub !== "string") return null;

  const { data: profileRow, error } = await supabase
    .from("profiles")
    .select(
      `
      id,
      full_name,
      email,
      avatar_url,
      department,
      phone,
      joined_on,
      status,
      role_id,
      manager_id,
      capacity_limit,
      role:roles(id, name, slug, permissions)
    `,
    )
    .eq("id", claims.sub)
    .single();

  if (error || !profileRow) {
    return null;
  }

  const rawRole = Array.isArray(profileRow.role) ? profileRow.role[0] : profileRow.role;
  const roleSlug: AppRole = (rawRole?.slug as AppRole) ?? "member";
  const permissions: PermissionKey[] = Array.isArray(rawRole?.permissions)
    ? (rawRole.permissions as PermissionKey[])
    : ["read_only"];

  const profile: ProfileRecord = {
    id: profileRow.id,
    full_name: profileRow.full_name,
    email: profileRow.email,
    avatar_url: profileRow.avatar_url,
    department: profileRow.department,
    phone: profileRow.phone,
    joined_on: profileRow.joined_on,
    status: profileRow.status,
    role_id: profileRow.role_id,
    manager_id: profileRow.manager_id,
    capacity_limit: profileRow.capacity_limit,
    role: rawRole
      ? {
          id: rawRole.id,
          name: rawRole.name,
          slug: rawRole.slug as AppRole,
          permissions,
        }
      : null,
  };

  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : profile.email,
    profile,
    roleSlug,
    permissions,
  };
});

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.profile.status === "inactive") {
    redirect("/login?error=inactive");
  }
  return ctx;
}

export function hasPermission(ctx: AuthContext, permission: PermissionKey): boolean {
  if (ctx.roleSlug === "admin") return true;
  return ctx.permissions.includes(permission);
}

export function canManageUsers(ctx: AuthContext): boolean {
  return ctx.roleSlug === "admin" || ctx.roleSlug === "manager" || hasPermission(ctx, "manage_users");
}

export function canManageRoles(ctx: AuthContext): boolean {
  return ctx.roleSlug === "admin" || hasPermission(ctx, "manage_roles");
}

export function canManageDuties(ctx: AuthContext): boolean {
  return (
    ctx.roleSlug === "admin" ||
    ctx.roleSlug === "manager" ||
    hasPermission(ctx, "manage_duties")
  );
}

export function canCreateOrAssignTasks(ctx: AuthContext): boolean {
  return ctx.roleSlug !== "viewer";
}
