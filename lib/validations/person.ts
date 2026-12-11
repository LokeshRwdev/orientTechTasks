import { z } from "zod";

export const userStatusEnum = z.enum(["active", "inactive"]);

export const createMemberSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  department: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role_id: z.string().uuid("Select a valid role"),
  manager_id: z.string().uuid().optional().nullable(),
  status: userStatusEnum.default("active"),
  joined_on: z.string().optional(),
  capacity_limit: z.coerce.number().int().min(1).max(50).default(5),
  send_invite: z.boolean().default(true),
  initial_password: z.string().min(8).optional(),
});

export const updateMemberSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(120),
  department: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role_id: z.string().uuid(),
  manager_id: z.string().uuid().optional().nullable(),
  status: userStatusEnum,
  joined_on: z.string().optional(),
  capacity_limit: z.coerce.number().int().min(1).max(50).default(5),
});

export const responsibilitySchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  description: z.string().trim().max(500).optional().nullable(),
  role_id: z.string().uuid().optional().nullable(),
  user_id: z.string().uuid().optional().nullable(),
});
