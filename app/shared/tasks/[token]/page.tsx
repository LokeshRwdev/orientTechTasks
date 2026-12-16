import { createHash } from "node:crypto";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { CalendarDays, FileText, Paperclip } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAttachmentsBucket } from "@/lib/supabase/env";
import { formatBytes, isImageFile } from "@/lib/storage";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/utils";

export const metadata = {
  title: "Shared task | OTgrip Tasks",
  robots: { index: false, follow: false },
};

function formatDate(value: string | null) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

export default async function SharedTaskPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await io();
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const supabase = createAdminClient();
  const { data: link } = await supabase
    .from("task_public_links")
    .select("task_id")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (!link) notFound();

  const [{ data: task }, { data: attachments }] = await Promise.all([
    supabase.from("tasks")
      .select("id, task_key, title, description, status, priority, progress, start_date, due_date, estimated_hours, archived, updated_at")
      .eq("id", link.task_id)
      .eq("archived", false)
      .maybeSingle(),
    supabase.from("task_attachments")
      .select("id, file_name, file_path, content_type, size_bytes")
      .eq("task_id", link.task_id)
      .order("created_at", { ascending: true }),
  ]);
  if (!task) notFound();

  const attachmentRows = attachments ?? [];
  const signedResult = attachmentRows.length
    ? await supabase.storage.from(getAttachmentsBucket()).createSignedUrls(
        attachmentRows.map((attachment) => attachment.file_path),
        5 * 60,
      )
    : { data: [] };
  const signedUrls = new Map(
    (signedResult.data ?? []).flatMap((item) => item.path && item.signedUrl
      ? [[item.path, item.signedUrl] as const]
      : []),
  );

  const progress = Math.min(100, Math.max(0, task.progress ?? 0));
  return (
    <main className="min-h-screen bg-light-background px-4 py-8 text-light-on-surface dark:bg-dark-background dark:text-dark-on-surface sm:px-6">
      <article className="mx-auto w-full max-w-3xl rounded-xl border border-light-outline-variant bg-light-surface p-5 shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-light-surface-container px-2 py-1 font-mono text-label-sm text-light-on-surface-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant">{task.task_key}</span>
          <span className="rounded-full bg-light-secondary-container px-3 py-1 text-label-sm text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container">{STATUS_LABELS[task.status]}</span>
          <span className="rounded-full bg-light-surface-container-high px-3 py-1 text-label-sm dark:bg-dark-surface-container-high">{PRIORITY_LABELS[task.priority]}</span>
        </div>
        <h1 className="mt-4 break-words font-headline text-headline-lg">{task.title}</h1>
        <p className="mt-3 whitespace-pre-wrap break-words font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{task.description || "No description provided."}</p>

        <section className="mt-6 grid grid-cols-1 gap-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low p-4 dark:border-dark-outline-variant dark:bg-dark-surface-container sm:grid-cols-3">
          <div>
            <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Progress</p>
            <p className="mt-1 font-headline text-title-md">{progress}%</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high"><div className="h-full rounded-full bg-light-primary dark:bg-dark-primary" style={{ width: `${progress}%` }} /></div>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><CalendarDays className="h-4 w-4" aria-hidden="true" />Due date</p>
            <p className="mt-1 font-body text-body-sm">{formatDate(task.due_date)}</p>
          </div>
          <div>
            <p className="text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Estimated effort</p>
            <p className="mt-1 font-body text-body-sm">{Number(task.estimated_hours ?? 0)} hours</p>
          </div>
        </section>

        {attachmentRows.length > 0 && (
          <section className="mt-7 border-t border-light-outline-variant pt-5 dark:border-dark-outline-variant">
            <h2 className="flex items-center gap-2 font-headline text-title-md"><Paperclip className="h-4 w-4" aria-hidden="true" />Attachments</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {attachmentRows.map((attachment) => {
                const signedUrl = signedUrls.get(attachment.file_path);
                return (
                  <li key={attachment.id} className="flex min-w-0 items-center gap-3 rounded border border-light-outline-variant bg-light-surface-container-low p-3 dark:border-dark-outline-variant dark:bg-dark-surface-container">
                    {isImageFile(attachment.content_type, attachment.file_name)
                      ? <span className="text-label-sm text-light-primary dark:text-dark-primary">Image</span>
                      : <FileText className="h-4 w-4 shrink-0 text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true" />}
                    {signedUrl
                      ? <a href={signedUrl} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-body-sm text-light-primary hover:underline dark:text-dark-primary">{attachment.file_name}</a>
                      : <span className="min-w-0 flex-1 truncate text-body-sm">{attachment.file_name}</span>}
                    <span className="shrink-0 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{formatBytes(attachment.size_bytes)}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">File links expire after five minutes. Reopen this task link to get fresh links.</p>
          </section>
        )}
        <p className="mt-7 border-t border-light-outline-variant pt-4 font-body text-label-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:text-dark-on-surface-variant">This task was shared by a workspace member. The link may stop working if they revoke it or archive the task.</p>
      </article>
    </main>
  );
}
