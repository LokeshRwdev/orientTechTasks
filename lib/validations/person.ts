import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";

export const userStatusEnum = z.enum(["active", "inactive"]);

export const createMemberSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required"),
  department: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role_id: postgresUuidSchema,
  manager_id: postgresUuidSchema.optional().nullable(),
  status: userStatusEnum.default("active"),
  joined_on: z.string().optional(),
  capacity_limit: z.coerce.number().int().min(1).max(50).default(5),
  send_invite: z.boolean().default(true),
  initial_password: z.string().min(8).optional(),
}).superRefine((values, context) => {
  if (!values.send_invite && !values.initial_password) {
    context.addIssue({
      code: "custom",
      path: ["initial_password"],
      message: "A temporary password is required when no invite is sent.",
    });
  }
});

export const updateMemberSchema = z.object({
  id: postgresUuidSchema,
  full_name: z.string().trim().min(2).max(120),
  department: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role_id: postgresUuidSchema,
  manager_id: postgresUuidSchema.optional().nullable(),
  status: userStatusEnum,
  joined_on: z.string().optional(),
  capacity_limit: z.coerce.number().int().min(1).max(50).default(5),
});

export const updateProfilePhoneSchema = z.object({
  user_id: postgresUuidSchema.optional(),
  phone: z
    .string()
    .trim()
    .max(40, "Phone number must be 40 characters or less")
    .optional()
    .nullable(),
});

export const responsibilitySchema = z.object({
  title: z.string().trim().min(2, "Title is required").max(200),
  description: z.string().trim().max(500).optional().nullable(),
  role_id: postgresUuidSchema.optional().nullable(),
  user_id: postgresUuidSchema.optional().nullable(),
});
