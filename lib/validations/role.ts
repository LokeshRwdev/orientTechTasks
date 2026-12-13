import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";

export const permissionKeyEnum = z.enum([
  "manage_users",
  "manage_roles",
  "manage_team_tasks",
  "edit_own_tasks",
  "manage_duties",
  "read_only",
]);

export const appRoleEnum = z.enum(["admin", "manager", "team_lead", "member", "viewer"]);

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Role name is required").max(60),
  slug: appRoleEnum.default("member"),
  description: z.string().trim().min(2, "Summary is required").max(300),
  permissions: z.array(permissionKeyEnum).default(["edit_own_tasks", "read_only"]),
});

export const updateRolePermissionsSchema = z.object({
  role_id: postgresUuidSchema,
  permissions: z.array(permissionKeyEnum),
});

export const workspaceSettingsSchema = z.object({
  company_name: z.string().trim().min(2, "Company name is required").max(120),
  default_capacity: z.coerce.number().int().min(1).max(50),
  warn_approaching_hours: z.coerce.number().int().min(1).max(336).default(48),
  notify_approaching: z.boolean(),
  notify_overdue: z.boolean(),
  notify_overload: z.boolean(),
});
