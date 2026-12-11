import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.roleSlug === "viewer") {
    return NextResponse.json({ error: "Viewers cannot upload files" }, { status: 403 });
  }

  const { id: taskId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File exceeds 10MB limit" }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `${taskId}/${Date.now()}-${safeName}`;
  const supabase = await createClient();

  const { error: uploadErr } = await supabase.storage
    .from("task-attachments")
    .upload(filePath, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 400 });
  }

  const { data: record, error: insertErr } = await supabase
    .from("task_attachments")
    .insert({
      task_id: taskId,
      user_id: ctx.userId,
      file_name: file.name,
      file_path: filePath,
      content_type: file.type || null,
      size_bytes: file.size,
    })
    .select("*")
    .single();

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 400 });
  }

  const { data: signed } = await supabase.storage
    .from("task-attachments")
    .createSignedUrl(filePath, 3600);

  return NextResponse.json({ attachment: { ...record, signedUrl: signed?.signedUrl } });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (ctx.roleSlug === "viewer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: taskId } = await context.params;
  const { searchParams } = new URL(request.url);
  const attachmentId = searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "attachmentId required" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("task_attachments")
    .select("id, file_path")
    .eq("id", attachmentId)
    .eq("task_id", taskId)
    .single();

  if (!row) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  await supabase.storage.from("task-attachments").remove([row.file_path]);
  const { error } = await supabase
    .from("task_attachments")
    .delete()
    .eq("id", attachmentId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
