import { Upload } from "tus-js-client";
import { createClient } from "@/lib/supabase/client";
import {
  getAttachmentsBucket,
  getSupabasePublishableKey,
  getSupabaseUrl,
} from "@/lib/supabase/env";

function createObjectPath(parentId: string, fileName: string) {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `${parentId}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
}

async function uploadResumable(
  file: File,
  bucketName: string,
  objectName: string,
  onProgress?: (progress: number) => void,
) {
  const supabase = createClient();
  const [{ data: sessionData, error: sessionError }, { data: userData, error: userError }] =
    await Promise.all([supabase.auth.getSession(), supabase.auth.getUser()]);
  if (sessionError || userError || !sessionData.session?.access_token || !userData.user) {
    throw new Error("Your session expired. Sign in again and retry the upload.");
  }

  const projectUrl = new URL(getSupabaseUrl());
  const storageHost = projectUrl.hostname.endsWith(".supabase.co")
    ? `${projectUrl.hostname.slice(0, -".supabase.co".length)}.storage.supabase.co`
    : projectUrl.host;
  const endpoint = `${projectUrl.protocol}//${storageHost}/storage/v1/upload/resumable`;
  const contentType = file.type || "application/octet-stream";

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: `Bearer ${sessionData.session!.access_token}`,
        apikey: getSupabasePublishableKey(),
      },
      metadata: {
        bucketName,
        objectName,
        contentType,
        cacheControl: "3600",
      },
      chunkSize: 6 * 1024 * 1024,
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      removeFingerprintOnSuccess: true,
      onProgress: (bytesUploaded, bytesTotal) => {
        onProgress?.(Math.round((bytesUploaded / bytesTotal) * 100));
      },
      onError: reject,
      onSuccess: () => resolve(),
    });
    upload.start();
  });

  return { supabase, user: userData.user, contentType };
}

async function removeUploadedObject(
  supabase: ReturnType<typeof createClient>,
  bucketName: string,
  objectPath: string,
) {
  const { error } = await supabase.storage.from(bucketName).remove([objectPath]);
  if (error) console.error("Failed to clean up an attachment after metadata insert failed", error);
}

export async function uploadTaskAttachment(
  taskId: string,
  file: File,
  onProgress?: (progress: number) => void,
) {
  const bucketName = getAttachmentsBucket();
  const objectPath = createObjectPath(taskId, file.name);
  const { supabase, user, contentType } = await uploadResumable(
    file,
    bucketName,
    objectPath,
    onProgress,
  );

  const { error } = await supabase.from("task_attachments").insert({
    task_id: taskId,
    user_id: user.id,
    file_name: file.name,
    file_path: objectPath,
    content_type: contentType,
    size_bytes: file.size,
  });
  if (error) {
    await removeUploadedObject(supabase, bucketName, objectPath);
    throw new Error(error.message);
  }
}

export async function uploadEventAttachment(
  eventLogId: string,
  file: File,
  onProgress?: (progress: number) => void,
) {
  const bucketName = "event-attachments";
  const objectPath = createObjectPath(eventLogId, file.name);
  const { supabase, user, contentType } = await uploadResumable(
    file,
    bucketName,
    objectPath,
    onProgress,
  );

  const { error } = await supabase.from("event_log_attachments").insert({
    event_log_id: eventLogId,
    uploaded_by: user.id,
    file_name: file.name,
    file_path: objectPath,
    content_type: contentType,
    size_bytes: file.size,
  });
  if (error) {
    await removeUploadedObject(supabase, bucketName, objectPath);
    throw new Error(error.message);
  }
}

export async function uploadWorkNoteAttachment(
  noteId: string,
  file: File,
  onProgress?: (progress: number) => void,
) {
  const bucketName = "work-note-attachments";
  const objectPath = createObjectPath(noteId, file.name);
  const { supabase, user, contentType } = await uploadResumable(
    file,
    bucketName,
    objectPath,
    onProgress,
  );
  const { error } = await supabase.from("work_note_attachments").insert({
    note_id: noteId,
    uploaded_by: user.id,
    file_name: file.name,
    file_path: objectPath,
    content_type: contentType,
    size_bytes: file.size,
  });
  if (error) {
    await removeUploadedObject(supabase, bucketName, objectPath);
    throw new Error(error.message);
  }
}
