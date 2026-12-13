"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Download, FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatBytes,
  isImageFile,
  validateAttachmentFile,
} from "@/lib/storage";
import { getMaxDocumentUploadMb } from "@/lib/supabase/env";
import type { AttachmentRecord } from "@/types/cadence";

interface TaskAttachmentsListProps {
  taskId: string;
  attachments: AttachmentRecord[];
  canEdit: boolean;
  compact?: boolean;
  onChanged: () => void;
}

export function TaskAttachmentsList({
  taskId,
  attachments,
  canEdit,
  compact = false,
  onChanged,
}: TaskAttachmentsListProps) {
  const { showToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setUploading(true);
    let uploaded = 0;
    try {
      for (const file of files) {
        const validationError = validateAttachmentFile(file);
        if (validationError) {
          showToast(validationError, { variant: "error" });
          continue;
        }
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(`/api/tasks/${taskId}/attachments`, {
          method: "POST",
          body: formData,
        });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error || `Failed to upload ${file.name}`);
        }
        uploaded += 1;
      }
      if (uploaded > 0) {
        showToast(
          uploaded === 1
            ? "Attachment uploaded"
            : `Uploaded ${uploaded} attachments`,
        );
        onChanged();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed", {
        variant: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (attachmentId: string) => {
    setRemovingId(attachmentId);
    try {
      const res = await fetch(
        `/api/tasks/${taskId}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        showToast("Failed to remove attachment", { variant: "error" });
        return;
      }
      showToast("Attachment removed");
      onChanged();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Failed to remove attachment",
        { variant: "error" },
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Paperclip
              className="w-4 h-4 text-light-on-surface-variant dark:text-dark-on-surface-variant"
              aria-hidden="true"
            />
            <h3 className={compact ? "font-body text-label-lg" : "font-headline text-headline-md"}>
              Attachments ({attachments.length})
            </h3>
          </div>
          <p className="mt-1 font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Images and documents · Up to {getMaxDocumentUploadMb()} MB per file
          </p>
        </div>
        {canEdit && (
          <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-white hover:opacity-90 text-label-md cursor-pointer shrink-0 min-h-10">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{uploading ? "Uploading files…" : "Upload files"}</span>
            <input
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT_ATTR}
              disabled={uploading}
              onChange={handleUpload}
              className="sr-only"
              aria-label="Upload images or documents"
            />
          </label>
        )}
      </div>

      {attachments.length === 0 ? (
        <div className="rounded-md border border-dashed border-light-outline-variant dark:border-dark-outline-variant p-4">
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No files attached yet. Upload photos or documents related to this task.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {attachments.map((att) => {
            const isImg = isImageFile(att.content_type, att.file_name);
            const sizeText = formatBytes(att.size_bytes);
            return (
              <div
                key={att.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {isImg && att.signedUrl ? (
                    <Image
                      src={att.signedUrl}
                      alt={att.file_name}
                      width={40}
                      height={40}
                      unoptimized
                      className="w-10 h-10 rounded object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0 bg-light-surface-container"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <a
                      href={att.signedUrl ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="block truncate font-medium hover:underline text-light-primary dark:text-dark-primary"
                    >
                      {att.file_name}
                    </a>
                    <span className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {isImg ? "Image" : "Document"}{sizeText ? ` · ${sizeText}` : ""}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-[52px] sm:pl-0">
                  {att.signedUrl && (
                    <a
                      href={att.signedUrl}
                      download={att.file_name}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Download ${att.file_name}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant px-2.5 text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Download</span>
                    </a>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(att.id)}
                      disabled={removingId === att.id}
                      aria-label={`Remove ${att.file_name}`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant px-2.5 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-danger hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>{removingId === att.id ? "Removing…" : "Remove"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
