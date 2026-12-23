"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function useRealtimeWorkspace(userId?: string) {
  const router = useRouter();

  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let pending: number | undefined;

    // A group update can emit many changes. Refresh at most once per burst,
    // even when changes keep arriving continuously.
    function scheduleRefresh() {
      if (disposed || pending !== undefined) return;
      pending = window.setTimeout(() => {
        pending = undefined;
        router.refresh();
      }, 250);
    }

    async function subscribe() {
      const { createClient } = await import("@/lib/supabase/client");
      if (disposed) return;
      const supabase = createClient();
      const channel = supabase
        .channel(`cadences-realtime-${userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "tasks" },
          scheduleRefresh,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          scheduleRefresh,
        )
        .subscribe();
      unsubscribe = () => void supabase.removeChannel(channel);
    }

    subscribe().catch((error: unknown) => {
      if (!disposed) console.error("Could not subscribe to workspace changes", error);
    });

    return () => {
      disposed = true;
      window.clearTimeout(pending);
      unsubscribe?.();
    };
  }, [router, userId]);
}
