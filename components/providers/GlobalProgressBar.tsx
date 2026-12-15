"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

function GlobalProgressBarInner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const clearTimers = () => {
    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (
        nextUrl.origin !== window.location.origin ||
        (nextUrl.pathname === window.location.pathname &&
          nextUrl.search === window.location.search)
      ) {
        return;
      }

      clearTimers();
      activeRef.current = true;
      setVisible(true);
      setProgress(22);

      trickleTimerRef.current = window.setInterval(() => {
        setProgress((prev) => (prev < 88 ? Math.min(88, prev + 8) : prev));
      }, 180);
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearTimers();

    const finishTimer = window.setTimeout(() => {
      setProgress(100);
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    }, 0);

    return () => window.clearTimeout(finishTimer);
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-50 h-0.5 pointer-events-none"
    >
      <div
        className="h-full bg-light-primary dark:bg-dark-primary transition-[width,opacity] duration-200 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

/** Top-edge navigation progress indicator wrapped in Suspense for Next.js 16 Cache Components. */
export function GlobalProgressBar() {
  return (
    <Suspense fallback={null}>
      <GlobalProgressBarInner />
    </Suspense>
  );
}
