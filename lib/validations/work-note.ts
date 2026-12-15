import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";

const workNoteFields = z.object({
  title: z.string().trim().max(160, "Keep the note title under 160 characters.").optional().nullable(),
  content: z.string().trim().min(1, "Write something in your note.").max(20000, "Notes must be 20,000 characters or less."),
  task_id: postgresUuidSchema.optional().nullable(),
});

export const createWorkNoteSchema = workNoteFields;
export const updateWorkNoteSchema = workNoteFields.extend({ id: postgresUuidSchema });
export const workNoteIdSchema = postgresUuidSchema;
