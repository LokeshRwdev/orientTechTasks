import { Layers } from "lucide-react";

export default function Loading() {
  return (
    <main
      className="fixed inset-0 z-[100] flex min-h-screen items-center justify-center bg-light-surface dark:bg-dark-surface"
      role="status"
      aria-live="polite"
      aria-label="Loading OTgrip Tasks"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-lg">
          <Layers className="h-7 w-7" aria-hidden="true" />
        </div>
        <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-light-outline-variant dark:border-dark-outline-variant border-t-light-primary dark:border-t-dark-primary" />
        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Getting things ready…
        </p>
      </div>
    </main>
  );
}
