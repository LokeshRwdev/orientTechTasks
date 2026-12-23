"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const INSTALLED_KEY = "otgrip-pwa-installed";
const DISMISSED_KEY = "otgrip-pwa-install-dismissed-at";
const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

function isRunningInstalled() {
  const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    standaloneNavigator.standalone === true
  );
}

export function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const standalone = isRunningInstalled();
    let wasInstalled = standalone;
    try {
      wasInstalled ||= localStorage.getItem(INSTALLED_KEY) === "true";
    } catch {
      // Installed-mode detection still works when browser storage is disabled.
    }

    if (standalone) {
      try {
        localStorage.setItem(INSTALLED_KEY, "true");
      } catch {
        // The standalone check is sufficient for this session.
      }
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error: unknown) => {
        console.error("Could not register the OTgrip Tasks service worker:", error);
      });
    }

    // Installed sessions need the service worker, but no prompt state or listeners.
    if (wasInstalled) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setVisible(false);
      try {
        localStorage.setItem(INSTALLED_KEY, "true");
      } catch {
        // The browser's appinstalled event marks this session as installed.
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    let dismissedAt = 0;
    try {
      dismissedAt = Number(localStorage.getItem(DISMISSED_KEY)) || 0;
    } catch {
      // Continue without persisted dismissal if storage is blocked.
    }

    const timeout = Date.now() - dismissedAt >= REMIND_AFTER_MS
      ? window.setTimeout(() => {
          setIsIos(
            /iphone|ipad|ipod/i.test(navigator.userAgent) ||
              (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
          );
          setVisible(true);
        }, 1800)
      : undefined;

    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    } catch {
      // Dismiss for the current view even if storage is blocked.
    }
  };

  const install = async () => {
    if (!installEvent) {
      setShowInstructions(true);
      return;
    }

    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    if (choice.outcome === "accepted") {
      setInstalled(true);
      setVisible(false);
      try {
        localStorage.setItem(INSTALLED_KEY, "true");
      } catch {
        // Keep the current session state even if storage is blocked.
      }
    } else {
      dismiss();
    }
  };

  if (!visible || installed) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-prompt-title"
        className="w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-5 shadow-[var(--cadence-shadow-overlay)] dark:border-dark-outline-variant dark:bg-dark-surface-container-low"
      >
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-light-primary p-2 text-white dark:bg-dark-primary">
            <Download className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="pwa-install-prompt-title" className="font-headline text-headline-md">
              {showInstructions ? "Add OTgrip Tasks to your home screen" : "Install OTgrip Tasks?"}
            </h2>
            <p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {showInstructions
                ? isIos
                  ? <>In Safari, tap <Share className="inline h-4 w-4 align-text-bottom" aria-label="Share" /> Share, choose <strong>“Add to Home Screen”</strong>, then tap <strong>Add</strong>.</>
                  : "Open your browser menu and choose “Install app” or “Add to Home screen.”"
                : "Add the app to your home screen for quick, app-like access."}
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="min-h-10 rounded px-4 py-2 font-body text-label-lg text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
          >
            Not now
          </button>
          {!showInstructions && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-10 rounded bg-light-primary px-4 py-2 font-body text-label-lg font-semibold text-white hover:bg-light-primary-container dark:bg-dark-primary dark:hover:bg-dark-primary-container"
            >
              Install app
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
