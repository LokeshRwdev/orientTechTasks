import {
  getAttachmentsBucket,
  getAvatarsBucket,
  getMaxDocumentUploadMb,
  getMaxImageUploadMb,
} from "@/lib/supabase/env";

export const AVATAR_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

export const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/json",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
]);

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "svg",
  "pdf",
  "txt",
  "csv",
  "md",
  "json",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "zip",
]);

export const AVATAR_ACCEPT_ATTR = "image/jpeg,image/png,image/webp,image/gif";
export const ATTACHMENT_ACCEPT_ATTR =
  "image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.json,.zip";

export function getMaxAvatarBytes(): number {
  return getMaxImageUploadMb() * 1024 * 1024;
}

export function getMaxAttachmentBytes(): number {
  return getMaxDocumentUploadMb() * 1024 * 1024;
}

export function getStorageBuckets() {
  return {
    avatars: getAvatarsBucket(),
    attachments: getAttachmentsBucket(),
  };
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? (parts.pop() ?? "") : "";
}

export function isImageFile(contentType?: string | null, fileName?: string): boolean {
  if (contentType && IMAGE_MIME_TYPES.has(contentType.toLowerCase())) {
    return true;
  }
  if (fileName) {
    const ext = getFileExtension(fileName);
    return ["jpg", "jpeg", "png", "webp", "gif", "svg"].includes(ext);
  }
  return false;
}

export function validateAvatarFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (file.size === 0) return "The selected image is empty.";
  if (!AVATAR_MIME_TO_EXT[file.type]) {
    return "Choose a JPG, PNG, WebP, or GIF image.";
  }
  const maxMb = getMaxImageUploadMb();
  if (file.size > maxMb * 1024 * 1024) {
    return `Avatar images must be ${maxMb} MB or smaller.`;
  }
  return null;
}

export function validateAttachmentFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (file.size === 0) return `${file.name} is empty.`;
  const maxMb = getMaxDocumentUploadMb();
  if (file.size > maxMb * 1024 * 1024) {
    return `${file.name} exceeds the ${maxMb} MB limit.`;
  }
  const ext = getFileExtension(file.name);
  const typeAllowed =
    IMAGE_MIME_TYPES.has(file.type.toLowerCase()) ||
    DOCUMENT_MIME_TYPES.has(file.type.toLowerCase());
  const extAllowed = ALLOWED_ATTACHMENT_EXTENSIONS.has(ext);
  if (!typeAllowed && !extAllowed) {
    return `${file.name} is not a supported image or document type.`;
  }
  return null;
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
