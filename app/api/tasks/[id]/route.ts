import { getAuthContext } from "@/lib/auth";
import { getTaskById } from "@/lib/queries";
import { postgresUuidSchema } from "@/lib/validations/uuid";

// The response can contain private comments and short-lived attachment URLs.
const headers = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: RouteContext<"/api/tasks/[id]">) {
  const { id } = await params;
  if (!postgresUuidSchema.safeParse(id).success) {
    return new Response(null, { status: 400, headers });
  }
  const ctx = await getAuthContext();
  if (!ctx) return new Response(null, { status: 401, headers });
  if (ctx.profile.status === "inactive") return new Response(null, { status: 403, headers });

  // Use the same user-scoped Supabase query as the full task page.
  const task = await getTaskById(id, { activeOnly: true });
  if (!task) return new Response(null, { status: 404, headers });
  return Response.json(task, { headers });
}
