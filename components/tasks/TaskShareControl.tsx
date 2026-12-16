"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Share2, Unlink } from "lucide-react";
import { createTaskPublicLinkAction, getTaskPublicLinkAction, revokeTaskPublicLinkAction } from "@/actions/task-public-links";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";

export function TaskShareControl({
  taskId,
  taskKey,
  title,
  initialLinkActive = false,
  compact = false,
}: {
  taskId: string;
  taskKey: string;
  title: string;
  initialLinkActive?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [linkActive, setLinkActive] = useState(initialLinkActive);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ensureLink = async () => {
    if (linkUrl) return linkUrl;
    if (linkActive) {
      const current = await getTaskPublicLinkAction(taskId);
      if (current.ok && current.data) {
        const url = `${window.location.origin}/shared/tasks/${current.data.token}`;
        setLinkUrl(url);
        return url;
      }
      if (!current.ok && !current.error.includes("needs to be refreshed once")) {
        showToast(current.error, { variant: "error" });
        return null;
      }
    }

    const created = await createTaskPublicLinkAction(taskId);
    if (!created.ok) {
      showToast(created.error, { variant: "error" });
      return null;
    }
    const url = `${window.location.origin}/shared/tasks/${created.data.token}`;
    setLinkUrl(url);
    setLinkActive(true);
    router.refresh();
    return url;
  };

  const share = async () => {
    setBusy(true);
    try {
      const url = await ensureLink();
      if (!url) return;
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: `${taskKey}: ${title}`, text: "A task was shared with you.", url });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Sharing isn’t available here, so the task link was copied.");
      } catch {
        showToast("The task link is ready. Copy it from the address field below.");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not share this task.", { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    setBusy(true);
    try {
      const url = await ensureLink();
      if (!url) return;
      await navigator.clipboard.writeText(url);
      showToast("Task link copied");
    } catch {
      showToast("Could not copy the link. Select it below and copy it manually.", { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!window.confirm("Revoke this public task link? Anyone using it will lose access.")) return;
    setBusy(true);
    try {
      const result = await revokeTaskPublicLinkAction(taskId);
      if (!result.ok) {
        showToast(result.error, { variant: "error" });
        return;
      }
      setLinkActive(false);
      setLinkUrl(null);
      showToast("Task link revoked");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => void share()}
          disabled={busy}
          aria-label={`Share task ${taskKey}`}
          title="Share task"
          className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container disabled:opacity-50"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
        {linkActive && <button
          type="button"
          onClick={() => void revoke()}
          disabled={busy}
          aria-label={`Revoke public link for ${taskKey}`}
          title="Revoke public link"
          className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container disabled:opacity-50"
        >
          <Unlink className="h-4 w-4" aria-hidden="true" />
        </button>}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" onClick={() => void share()} disabled={busy}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
        {busy ? "Preparing…" : "Share"}
      </Button>
      {linkActive && <Button type="button" variant="secondary" onClick={() => void revoke()} disabled={busy}>
        <Unlink className="h-4 w-4" aria-hidden="true" />Revoke link
      </Button>}
      {!linkActive && <Button type="button" variant="secondary" onClick={() => void copyLink()} disabled={busy}>
        <Link2 className="h-4 w-4" aria-hidden="true" />Create & copy link
      </Button>}
      {linkActive && <span className="w-full text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Public link active</span>}
      {linkUrl && <input
        readOnly
        aria-label="Public task link"
        value={linkUrl}
        onFocus={(event) => event.currentTarget.select()}
        className="w-full rounded border border-light-outline-variant bg-light-surface px-3 py-2 text-label-sm dark:border-dark-outline-variant dark:bg-dark-surface"
      />}
    </div>
  );
}
