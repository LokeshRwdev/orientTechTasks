import { z } from "zod";
import { postgresUuidSchema } from "@/lib/validations/uuid";

const eventFields = z.object({
  title: z.string().trim().min(2, "Event title must be at least 2 characters.").max(180),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid event date."),
  location: z.string().trim().max(200).optional().nullable(),
  experience: z.string().trim().max(10000).optional().nullable(),
  task_ids: z.array(postgresUuidSchema).max(100, "You can link up to 100 tasks."),
});

export const createEventLogSchema = eventFields;
export const updateEventLogSchema = eventFields.extend({
  id: postgresUuidSchema,
});

export const eventLogIdSchema = postgresUuidSchema;
