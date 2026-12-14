export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || "";
}

export function getSupabasePublishableKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  );
}

export function getSupabaseSecretKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  );
}

export function getAvatarsBucket(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_AVATARS_BUCKET || "avatars";
}

export function getAttachmentsBucket(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ATTACHMENTS_BUCKET || "task-attachments";
}

export function getMaxImageUploadMb(): number {
  const parsed = Number(process.env.NEXT_PUBLIC_MAX_IMAGE_UPLOAD_MB);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

export function getMaxDocumentUploadMb(): number {
  const parsed = Number(process.env.NEXT_PUBLIC_MAX_DOCUMENT_UPLOAD_MB);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
}
