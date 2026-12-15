"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

function shouldTrackRequest(rawUrl: string, method: string, headers: Headers): boolean {
  try {
    const url = new URL(rawUrl, window.location.href);
    const isPrefetch =
      headers.get("next-router-prefetch") === "1" ||
      headers.get("purpose") === "prefetch" ||
      headers.get("x-middleware-prefetch") === "1";

    if (url.origin === window.location.origin) {
      if (url.pathname.startsWith("/api/") || headers.has("next-action")) return true;
      return (
        (url.searchParams.has("_rsc") || headers.get("accept")?.includes("text/x-component") === true) &&
        !isPrefetch
      );
    }

    return (
      /(^|\.)supabase\.(co|in|net)$/.test(url.hostname) &&
      /\/(rest\/v1|storage\/v1|auth\/v1|functions\/v1|graphql\/v1)(\/|$)/.test(url.pathname)
    );
  } catch {
    return method !== "GET";
  }
}

function GlobalProgressBarInner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const visibleRef = useRef(false);
  const pendingRequestsRef = useRef(0);
  const navigationPendingRef = useRef(false);
  const lastPathnameRef = useRef(pathname);
  const revealTimeoutRef = useRef<number | null>(null);
  const finishTimeoutRef = useRef<number | null>(null);
  const navigationTimeoutRef = useRef<number | null>(null);
  const progressIntervalRef = useRef<number | null>(null);
  const finishIfIdleRef = useRef<() => void>(() => {});

  useEffect(() => {
    const clearAnimationTimers = () => {
      if (revealTimeoutRef.current !== null) {
        window.clearTimeout(revealTimeoutRef.current);
        revealTimeoutRef.current = null;
      }
      if (finishTimeoutRef.current !== null) {
        window.clearTimeout(finishTimeoutRef.current);
        finishTimeoutRef.current = null;
      }
      if (progressIntervalRef.current !== null) {
        window.clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
    };

    const startAnimation = () => {
      if (finishTimeoutRef.current !== null) {
        window.clearTimeout(finishTimeoutRef.current);
        finishTimeoutRef.current = null;
      }
      if (progressIntervalRef.current !== null) return;

      setProgress((current) => Math.max(current, 10));
      revealTimeoutRef.current = window.setTimeout(() => {
        visibleRef.current = true;
        setVisible(true);
        revealTimeoutRef.current = null;
      }, 90);
      progressIntervalRef.current = window.setInterval(() => {
        setProgress((current) => Math.min(92, current + Math.max(1, (92 - current) * 0.09)));
      }, 180);
    };

    const finishIfIdle = () => {
      if (pendingRequestsRef.current > 0 || navigationPendingRef.current) return;
      if (progressIntervalRef.current !== null) {
        window.clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      if (revealTimeoutRef.current !== null) {
        window.clearTimeout(revealTimeoutRef.current);
        revealTimeoutRef.current = null;
      }
      if (!visibleRef.current) {
        setProgress(0);
        return;
      }

      setProgress(100);
      finishTimeoutRef.current = window.setTimeout(() => {
        visibleRef.current = false;
        setVisible(false);
        setProgress(0);
        finishTimeoutRef.current = null;
      }, 220);
    };
    finishIfIdleRef.current = finishIfIdle;

    const beginRequest = () => {
      pendingRequestsRef.current += 1;
      startAnimation();
    };

    const endRequest = () => {
      pendingRequestsRef.current = Math.max(0, pendingRequestsRef.current - 1);
      finishIfIdle();
    };

    const beginNavigation = () => {
      navigationPendingRef.current = true;
      startAnimation();
      if (navigationTimeoutRef.current !== null) {
        window.clearTimeout(navigationTimeoutRef.current);
      }
      // Let a long navigation complete naturally; this prevents a canceled
      // navigation from leaving the progress bar active indefinitely.
      navigationTimeoutRef.current = window.setTimeout(() => {
        navigationPendingRef.current = false;
        navigationTimeoutRef.current = null;
        finishIfIdle();
      }, 15000);
    };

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

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (
          nextUrl.origin === window.location.origin &&
          nextUrl.pathname !== window.location.pathname
        ) {
          beginNavigation();
        }
      } catch {
        // Ignore links that cannot be parsed as URLs.
      }
    };

    const originalFetch = window.fetch;
    const xhrPrototype = XMLHttpRequest.prototype;
    const originalOpen = xhrPrototype.open;
    const originalSend = xhrPrototype.send;

    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = input instanceof Request ? input.url : String(input);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
      const tracked = shouldTrackRequest(requestUrl, method, headers);
      if (tracked) beginRequest();

      try {
        return originalFetch(input, init).finally(() => {
          if (tracked) endRequest();
        });
      } catch (error) {
        if (tracked) endRequest();
        throw error;
      }
    };

    xhrPrototype.open = function (
      this: XMLHttpRequest & { __otgripProgressTracked?: boolean },
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null,
    ) {
      this.__otgripProgressTracked = shouldTrackRequest(String(url), method.toUpperCase(), new Headers());
      return originalOpen.call(this, method, url, async ?? true, username ?? null, password ?? null);
    };

    xhrPrototype.send = function (
      this: XMLHttpRequest & { __otgripProgressTracked?: boolean; __otgripProgressListener?: () => void },
      body?: Document | XMLHttpRequestBodyInit | null,
    ) {
      if (this.__otgripProgressTracked) {
        beginRequest();
        const onLoadEnd = () => {
          endRequest();
          this.removeEventListener("loadend", onLoadEnd);
          this.__otgripProgressListener = undefined;
        };
        this.__otgripProgressListener = onLoadEnd;
        this.addEventListener("loadend", onLoadEnd, { once: true });
      }
      try {
        return originalSend.call(this, body);
      } catch (error) {
        if (this.__otgripProgressTracked) endRequest();
        throw error;
      }
    };

    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", beginNavigation);

    return () => {
      window.fetch = originalFetch;
      xhrPrototype.open = originalOpen;
      xhrPrototype.send = originalSend;
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", beginNavigation);
      clearAnimationTimers();
      if (navigationTimeoutRef.current !== null) {
        window.clearTimeout(navigationTimeoutRef.current);
        navigationTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (lastPathnameRef.current === pathname) return;
    lastPathnameRef.current = pathname;
    navigationPendingRef.current = false;
    if (navigationTimeoutRef.current !== null) {
      window.clearTimeout(navigationTimeoutRef.current);
      navigationTimeoutRef.current = null;
    }
    finishIfIdleRef.current();
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px] bg-transparent"
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
    >
      <div
        className="h-full rounded-r-full bg-light-primary shadow-[0_0_10px_rgba(163,62,0,0.55)] transition-[width] duration-200 ease-out dark:bg-dark-primary dark:shadow-[0_0_10px_rgba(255,181,150,0.6)]"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

/** Tracks client navigation and backend requests without blocking page rendering. */
export function GlobalProgressBar() {
  return (
    <Suspense fallback={null}>
      <GlobalProgressBarInner />
    </Suspense>
  );
}
