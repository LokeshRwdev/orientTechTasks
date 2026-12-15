"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type LanguagePackStatus = "available" | "downloadable" | "downloading" | "unavailable";

interface SpeechRecognitionConstructorWithPacks extends SpeechRecognitionConstructor {
  available?: (options: { langs: string[]; processLocally: true }) => Promise<LanguagePackStatus>;
  install?: (options: { langs: string[]; processLocally: true }) => Promise<boolean>;
}

export function SpeechDictationButton({
  active,
  onClick,
  fieldLabel,
}: {
  active: boolean;
  onClick: () => void;
  fieldLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${active ? "Stop" : "Start"} speech dictation for ${fieldLabel}`}
      aria-pressed={active}
      title={active ? "Stop dictation" : "Dictate with speech recognition"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
        active
          ? "bg-danger-container text-danger"
          : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
      }`}
    >
      {active ? (
        <MicOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Mic className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function useSpeechDictation() {
  const { showToast } = useToast();
  const [activeField, setActiveField] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef("");
  const attemptRef = useRef(0);

  const stop = useCallback(() => {
    attemptRef.current += 1;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setActiveField(null);
    setStatus(null);
  }, []);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  const toggle = useCallback(
    async (field: string, currentValue: string, onValueChange: (value: string) => void) => {
      if (activeField === field) {
        stop();
        return;
      }
      if (recognitionRef.current) stop();

      const speechWindow = window as Window & {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
      };
      const Recognition = (speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition) as
        | SpeechRecognitionConstructorWithPacks
        | undefined;
      if (!Recognition) {
        showToast("Speech recognition is not supported by this browser.", { variant: "error" });
        return;
      }

      const requestId = ++attemptRef.current;
      setActiveField(field);
      setStatus("Preparing speech recognition…");

      let locale = navigator.language || "en-US";
      let canRunLocally = false;
      try {
        if (Recognition.available) {
          const locales = [locale];
          if (locale.toLowerCase().startsWith("en-")) locales.push("en-US", "en-GB");

          let selectedLocale: string | null = null;
          for (const candidate of [...new Set(locales)]) {
            let availability: LanguagePackStatus;
            try {
              availability = await Recognition.available({ langs: [candidate], processLocally: true });
            } catch {
              // Use the browser's regular speech service if local detection fails.
              break;
            }
            if (availability === "available") {
              selectedLocale = candidate;
              canRunLocally = true;
              break;
            }
            if (
              (availability === "downloadable" || availability === "downloading") &&
              Recognition.install
            ) {
              setStatus(`Preparing the ${candidate} language pack on this device…`);
              try {
                if (await Recognition.install({ langs: [candidate], processLocally: true })) {
                  selectedLocale = candidate;
                  canRunLocally = true;
                  break;
                }
              } catch {
                // Continue with another local locale or the browser service.
              }
            }
            if (requestId !== attemptRef.current) return;
          }

          if (selectedLocale) {
            locale = selectedLocale;
          } else {
            setStatus("No local language pack found. Using your browser’s speech service; audio may be processed online…");
          }
        }

        if (requestId !== attemptRef.current) return;
        const recognition = new Recognition();
        recognition.lang = locale;
        recognition.continuous = true;
        recognition.interimResults = true;
        if (canRunLocally && "processLocally" in recognition) recognition.processLocally = true;

        baseTextRef.current = currentValue.trimEnd();
        recognition.onresult = (event) => {
          if (recognitionRef.current !== recognition) return;
          const transcript = Array.from(event.results)
            .map((result) => result[0]?.transcript ?? "")
            .join("")
            .trim();
          onValueChange([baseTextRef.current, transcript].filter(Boolean).join(" "));
        };
        recognition.onerror = (event) => {
          if (recognitionRef.current !== recognition || event.error === "aborted") return;
          const messages: Record<string, string> = {
            "not-allowed": "Allow microphone access in your browser to dictate.",
            "service-not-allowed": "The browser speech recognition service is unavailable right now. Check your connection and try again.",
            "language-not-supported": `Speech recognition does not support ${recognition.lang} in this browser.`,
            "no-speech": "No speech was detected. Try again when you are ready.",
          };
          showToast(messages[event.error] ?? "Could not start speech dictation.", { variant: "error" });
          recognitionRef.current = null;
          setActiveField(null);
          setStatus(null);
        };
        recognition.onend = () => {
          if (recognitionRef.current !== recognition) return;
          recognitionRef.current = null;
          setActiveField(null);
          setStatus(null);
        };

        recognitionRef.current = recognition;
        setStatus(
          canRunLocally
            ? `Listening on this device in ${locale}…`
            : `Listening with browser speech recognition in ${locale}… Audio may be processed online.`,
        );
        recognition.start();
      } catch (error) {
        if (requestId !== attemptRef.current) return;
        setActiveField(null);
        setStatus(null);
        showToast(error instanceof Error ? error.message : "Could not prepare speech recognition.", {
          variant: "error",
        });
      }
    },
    [activeField, showToast, stop],
  );

  return { activeField, status, toggle, stop };
}
