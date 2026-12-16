import { createHash } from "node:crypto";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { FileText, Paperclip } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatBytes, isImageFile } from "@/lib/storage";

export const metadata = {
  title: "Shared work note | OTgrip Tasks",
  robots: { index: false, follow: false },
};

export default async function SharedWorkNotePage({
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
    .from("work_note_public_links")
    .select("note_id")
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (!link) notFound();

  const [{ data: note }, { data: attachments }] = await Promise.all([
    supabase.from("work_notes").select("title, content, updated_at").eq("id", link.note_id).maybeSingle(),
    supabase.from("work_note_attachments")
      .select("id, file_name, file_path, content_type, size_bytes")
      .eq("note_id", link.note_id)
      .order("created_at", { ascending: true }),
  ]);
  if (!note) notFound();

  const attachmentRows = attachments ?? [];
  const signedResult = attachmentRows.length
    ? await supabase.storage.from("work-note-attachments").createSignedUrls(
        attachmentRows.map((attachment) => attachment.file_path),
        5 * 60,
      )
    : { data: [] };
  const signedUrls = new Map(
    (signedResult.data ?? []).flatMap((item) => item.path && item.signedUrl
      ? [[item.path, item.signedUrl] as const]
      : []),
  );

  return (
    <main className="min-h-screen bg-light-background px-4 py-8 text-light-on-surface dark:bg-dark-background dark:text-dark-on-surface sm:px-6">
      <article className="mx-auto w-full max-w-3xl rounded-xl border border-light-outline-variant bg-light-surface p-5 shadow-sm dark:border-dark-outline-variant dark:bg-dark-surface sm:p-8">
        <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Shared work note</p>
        <h1 className="mt-2 break-words font-headline text-headline-lg">{note.title || "Untitled note"}</h1>
        <p className="mt-2 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Updated {new Date(note.updated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
        </p>
        <div className="mt-6 whitespace-pre-wrap break-words border-t border-light-outline-variant pt-6 font-body text-body-md dark:border-dark-outline-variant">
          {note.content}
        </div>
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
                    {signedUrl ? (
                      <a href={signedUrl} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-body-sm text-light-primary hover:underline dark:text-dark-primary">{attachment.file_name}</a>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-body-sm">{attachment.file_name}</span>
                    )}
                    <span className="shrink-0 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{formatBytes(attachment.size_bytes)}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">File links expire after five minutes. Reopen this note link to get fresh links.</p>
          </section>
        )}
        <p className="mt-7 border-t border-light-outline-variant pt-4 font-body text-label-sm text-light-on-surface-variant dark:border-dark-outline-variant dark:text-dark-on-surface-variant">This note was shared by its owner. The link may stop working if they revoke it.</p>
      </article>
    </main>
  );
}
