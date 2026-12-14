"use client";

import { useEffect, useRef, useState } from "react";

function shouldTrackRequest(
  rawUrl: string,
  method: string,
  headers: Headers,
): boolean {
  try {
    const url = new URL(rawUrl, window.location.href);
    const isPrefetch =
      headers.get("next-router-prefetch") === "1" ||
      headers.get("purpose") === "prefetch" ||
      headers.get("x-middleware-prefetch") === "1";

    if (url.origin === window.location.origin) {
      if (url.pathname.startsWith("/api/")) return true;
      if (headers.has("next-action")) return true;
      if (
        (url.searchParams.has("_rsc") || headers.get("accept")?.includes("text/x-component")) &&
        !isPrefetch
      ) {
        return true;
      }
      return false;
    }

    return (
      /(^|\.)supabase\.(co|in|net)$/.test(url.hostname) &&
      /\/(rest\/v1|storage\/v1|auth\/v1|functions\/v1|graphql\/v1)(\/|$)/.test(
        url.pathname,
      )
    );
  } catch {
    return method !== "GET";
  }
}

export function GlobalProgressBar() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const visibleRef = useRef(false);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const originalFetch = window.fetch;
    const xhrPrototype = XMLHttpRequest.prototype;
    const originalOpen = xhrPrototype.open;
    const originalSend = xhrPrototype.send;
    let pendingRequests = 0;
    let revealTimeout: number | undefined;
    let finishTimeout: number | undefined;
    let progressInterval: number | undefined;

    const begin = () => {
      pendingRequests += 1;
      if (pendingRequests !== 1) return;

      window.clearTimeout(revealTimeout);
      window.clearTimeout(finishTimeout);
      setProgress(10);
      revealTimeout = window.setTimeout(() => setVisible(true), 90);
      progressInterval = window.setInterval(() => {
        setProgress((current) => Math.min(92, current + Math.max(1, (92 - current) * 0.09)));
      }, 180);
    };

    const end = () => {
      pendingRequests = Math.max(0, pendingRequests - 1);
      if (pendingRequests > 0) return;

      window.clearInterval(progressInterval);
      window.clearTimeout(revealTimeout);
      if (!visibleRef.current) {
        setVisible(false);
        setProgress(0);
        return;
      }

      setProgress(100);
      finishTimeout = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    };

    const beginNavigation = () => {
      begin();
      window.setTimeout(end, 700);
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
      if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
      try {
        const nextUrl = new URL(anchor.href);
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

    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const requestUrl = input instanceof Request ? input.url : String(input);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
      const tracked = shouldTrackRequest(requestUrl, method, headers);
      if (tracked) begin();

      try {
        return originalFetch(input, init).finally(() => {
          if (tracked) end();
        });
      } catch (error) {
        if (tracked) end();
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
      const headers = new Headers();
      this.__otgripProgressTracked = shouldTrackRequest(String(url), method.toUpperCase(), headers);
      return originalOpen.call(this, method, url, async ?? true, username ?? null, password ?? null);
    };

    xhrPrototype.send = function (
      this: XMLHttpRequest & { __otgripProgressTracked?: boolean; __otgripProgressListener?: () => void },
      body?: Document | XMLHttpRequestBodyInit | null,
    ) {
      if (this.__otgripProgressTracked) {
        begin();
        const onLoadEnd = () => {
          end();
          this.removeEventListener("loadend", onLoadEnd);
          this.__otgripProgressListener = undefined;
        };
        this.__otgripProgressListener = onLoadEnd;
        this.addEventListener("loadend", onLoadEnd, { once: true });
      }
      try {
        return originalSend.call(this, body);
      } catch (error) {
        if (this.__otgripProgressTracked) end();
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
      window.clearTimeout(revealTimeout);
      window.clearTimeout(finishTimeout);
      window.clearInterval(progressInterval);
    };
  }, []);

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
        className="h-full rounded-r-full bg-light-primary dark:bg-dark-primary shadow-[0_0_10px_rgba(163,62,0,0.55)] dark:shadow-[0_0_10px_rgba(255,181,150,0.6)]"
        style={{ width: `${progress}%`, transition: "width 180ms ease-out" }}
      />
    </div>
  );
}
