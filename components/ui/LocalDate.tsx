"use client";

import { memo, useSyncExternalStore } from "react";

const formats = {
  date: {},
  event: { month: "short", day: "numeric", year: "numeric" },
  full: { dateStyle: "full" },
  timestamp: { dateStyle: "medium", timeStyle: "short" },
} as const;

type Format = keyof typeof formats;
const formatters = new Map<string, Intl.DateTimeFormat>();
const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

// Use identical text on the server and during hydration, then the device's
// locale. Reuse formatters for long lists and update only the date text.
export const LocalDate = memo(function LocalDate({
  value,
  format = "date",
}: {
  value: string;
  format?: Format;
}) {
  const local = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  // A calendar date has no time zone and must keep its day in every locale.
  const utc = !local || value.length === 10;
  const key = `${format}:${local}:${utc}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(local ? undefined : "en-GB", {
      ...formats[format],
      timeZone: utc ? "UTC" : undefined,
    });
    formatters.set(key, formatter);
  }
  return <time dateTime={value}>{formatter.format(new Date(value))}</time>;
});
