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
import type { EventLogAttachmentRecord } from "@/types/cadence";

export function EventLogAttachments({
  eventLogId,
  attachments,
  canEdit,
  onChanged,
}: {
  eventLogId: string;
  attachments: EventLogAttachmentRecord[];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;

    setUploading(true);
    let uploaded = 0;
    const failed: string[] = [];
    try {
      for (const file of files) {
        const validationError = validateAttachmentFile(file);
        if (validationError) {
          failed.push(`${file.name}: ${validationError}`);
          continue;
        }
        const body = new FormData();
        body.append("file", file);
        try {
          const response = await fetch(`/api/events/${eventLogId}/attachments`, {
            method: "POST",
            body,
          });
          const result = (await response.json()) as { error?: string };
          if (!response.ok) throw new Error(result.error || "Upload failed");
          uploaded += 1;
        } catch (error) {
          failed.push(
            `${file.name}: ${error instanceof Error ? error.message : "Upload failed"}`,
          );
        }
      }
      if (uploaded > 0) {
        showToast(`Uploaded ${uploaded} file${uploaded === 1 ? "" : "s"}`);
        onChanged();
      }
      if (failed.length > 0) {
        showToast(`${failed.length} file${failed.length === 1 ? "" : "s"} could not be uploaded.`, {
          variant: "error",
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (attachmentId: string) => {
    setRemovingId(attachmentId);
    try {
      const response = await fetch(
        `/api/events/${eventLogId}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
        { method: "DELETE" },
      );
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Remove failed");
      showToast("Event file removed");
      onChanged();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not remove the file.",
        { variant: "error" },
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />
            <h2 className="font-headline text-headline-md">Event files ({attachments.length})</h2>
          </div>
          <p className="mt-1 text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Photos and documents · Up to {getMaxDocumentUploadMb()} MB per file
          </p>
        </div>
        {canEdit && (
          <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded bg-light-primary dark:bg-dark-primary px-3.5 py-2 text-label-md text-white hover:opacity-90">
            <Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? "Uploading files…" : "Upload files"}
            <input
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT_ATTR}
              disabled={uploading}
              onChange={handleUpload}
              className="sr-only"
              aria-label="Upload images or documents for this event"
            />
          </label>
        )}
      </div>

      {attachments.length === 0 ? (
        <p className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No files attached yet. Add photos or documents from this event.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {attachments.map((attachment) => {
            const image = isImageFile(attachment.content_type, attachment.file_name);
            return (
              <div
                key={attachment.id}
                className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-3"
              >
                {image && attachment.signedUrl ? (
                  <Image
                    src={attachment.signedUrl}
                    alt={attachment.file_name}
                    width={52}
                    height={52}
                    unoptimized
                    className="h-13 w-13 shrink-0 rounded object-cover bg-light-surface-container dark:bg-dark-surface-container-high"
                  />
                ) : (
                  <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={attachment.signedUrl ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-body-sm font-medium text-light-primary dark:text-dark-primary hover:underline"
                  >
                    {attachment.file_name}
                  </a>
                  <p className="text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {image ? "Image" : "Document"}{formatBytes(attachment.size_bytes) ? ` · ${formatBytes(attachment.size_bytes)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 pl-[64px] sm:pl-0">
                  {attachment.signedUrl && (
                    <a
                      href={attachment.signedUrl}
                      download={attachment.file_name}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Download ${attachment.file_name}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant px-2.5 text-label-md hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download</span>
                    </a>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleRemove(attachment.id)}
                      disabled={removingId === attachment.id}
                      aria-label={`Remove ${attachment.file_name}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant px-2.5 text-label-md text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-danger dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container-high disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>{removingId === attachment.id ? "Removing…" : "Remove"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
