import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getAttachmentsBucket } from "@/lib/supabase/env";
import { getFileExtension, validateAttachmentFile } from "@/lib/storage";

const EXT_FALLBACK_MIME: Record<string, string> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/markdown",
  json: "application/json",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
};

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

  const validationError = validateAttachmentFile(file);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const bucket = getAttachmentsBucket();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `${taskId}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const ext = getFileExtension(file.name);
  const resolvedType =
    file.type || EXT_FALLBACK_MIME[ext] || "application/octet-stream";

  const supabase = await createClient();

  const { error: uploadErr } = await supabase.storage
    .from(bucket)
    .upload(filePath, file, {
      contentType: resolvedType,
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
      content_type: resolvedType,
      size_bytes: file.size,
    })
    .select("*")
    .single();

  if (insertErr) {
    const { error: cleanupError } = await supabase.storage
      .from(bucket)
      .remove([filePath]);
    if (cleanupError) {
      console.error(
        "Failed to clean up task attachment after database insert failure",
        cleanupError,
      );
    }
    return NextResponse.json({ error: insertErr.message }, { status: 400 });
  }

  const { data: signed, error: signedUrlError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(filePath, 3600);
  if (signedUrlError) {
    console.error(
      "Failed to create a signed URL for uploaded task attachment",
      signedUrlError,
    );
  }

  return NextResponse.json({
    attachment: { ...record, signedUrl: signed?.signedUrl },
  });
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

  const bucket = getAttachmentsBucket();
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

  const { error: storageError } = await supabase.storage
    .from(bucket)
    .remove([row.file_path]);
  if (storageError) {
    return NextResponse.json({ error: storageError.message }, { status: 400 });
  }

  const { error } = await supabase
    .from("task_attachments")
    .delete()
    .eq("id", attachmentId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
