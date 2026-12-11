"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { X } from "lucide-react";

interface ToastItem {
  id: string;
  message: string;
  variant?: "default" | "error" | "success";
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
}

interface ToastContextValue {
  showToast: (
    message: string,
    options?: {
      variant?: "default" | "error" | "success";
      undoLabel?: string;
      onUndo?: () => void | Promise<void>;
      durationMs?: number;
    },
  ) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options?: {
        variant?: "default" | "error" | "success";
        undoLabel?: string;
        onUndo?: () => void | Promise<void>;
        durationMs?: number;
      },
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        message,
        variant: options?.variant ?? "default",
        undoLabel: options?.undoLabel,
        onUndo: options?.onUndo,
      };
      setToasts((prev) => [...prev, item]);
      const duration = options?.durationMs ?? (options?.onUndo ? 5000 : 3200);
      setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`px-4 py-2.5 rounded shadow-lg font-body text-body-md flex items-center justify-between gap-3 ${
              t.variant === "error"
                ? "bg-danger text-on-danger"
                : "bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface"
            }`}
          >
            <span>{t.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {t.onUndo && (
                <button
                  type="button"
                  onClick={async () => {
                    await t.onUndo?.();
                    dismiss(t.id);
                  }}
                  className="font-semibold text-light-inverse-primary dark:text-dark-inverse-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-inverse-primary rounded-sm px-1"
                >
                  {t.undoLabel ?? "Undo"}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current rounded-sm"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
