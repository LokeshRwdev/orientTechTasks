import { z } from "zod";

// PostgreSQL accepts any canonical 8-4-4-4-12 hexadecimal UUID, including
// deterministic IDs whose version and variant bits are not RFC-tagged.
export const postgresUuidSchema = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  "Enter a valid ID",
);
