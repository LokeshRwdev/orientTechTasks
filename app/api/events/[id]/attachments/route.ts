import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { validateAttachmentFile } from "@/lib/storage";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.roleSlug === "viewer") {
    return NextResponse.json({ error: "Viewers cannot upload event files" }, { status: 403 });
  }

  const { id: eventLogId } = await context.params;
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  const validationError = validateAttachmentFile(file);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = `${eventLogId}/${crypto.randomUUID()}-${safeName}`;
  const supabase = await createClient();
  const { error: uploadError } = await supabase.storage
    .from("event-attachments")
    .upload(filePath, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  const { data: attachment, error: insertError } = await supabase
    .from("event_log_attachments")
    .insert({
      event_log_id: eventLogId,
      uploaded_by: auth.userId,
      file_name: file.name,
      file_path: filePath,
      content_type: file.type || null,
      size_bytes: file.size,
    })
    .select("*")
    .single();

  if (insertError || !attachment) {
    const { error: cleanupError } = await supabase.storage
      .from("event-attachments")
      .remove([filePath]);
    if (cleanupError) {
      console.error("Could not clean up event file after metadata insert failure", cleanupError);
    }
    return NextResponse.json(
      { error: insertError?.message ?? "Could not save attachment details" },
      { status: 400 },
    );
  }

  const { data: signed } = await supabase.storage
    .from("event-attachments")
    .createSignedUrl(filePath, 3600);
  return NextResponse.json({ attachment: { ...attachment, signedUrl: signed?.signedUrl } });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (auth.roleSlug === "viewer") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: eventLogId } = await context.params;
  const attachmentId = new URL(request.url).searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json({ error: "attachmentId required" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: attachment, error: queryError } = await supabase
    .from("event_log_attachments")
    .select("id, file_path")
    .eq("id", attachmentId)
    .eq("event_log_id", eventLogId)
    .maybeSingle();
  if (queryError || !attachment) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
  }

  const { error: storageError } = await supabase.storage
    .from("event-attachments")
    .remove([attachment.file_path]);
  if (storageError) {
    return NextResponse.json({ error: storageError.message }, { status: 400 });
  }
  const { error: deleteError } = await supabase
    .from("event_log_attachments")
    .delete()
    .eq("id", attachment.id);
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
