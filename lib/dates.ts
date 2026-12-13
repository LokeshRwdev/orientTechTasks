import type { TaskStatus } from "@/types/database";

export type DeadlineKind = "ontrack" | "soon" | "overdue" | "none";

export interface DeadlineMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  kind: DeadlineKind;
  isOverdue: boolean;
  isDueSoon: boolean;
}

export function daysDiffFromToday(
  dateStr: string | null,
  referenceDate: Date | string = new Date(),
): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr.slice(0, 10)}T12:00:00`);
  const base =
    typeof referenceDate === "string" ? new Date(referenceDate) : referenceDate;
  const ref = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    12,
    0,
    0,
  );
  return Math.round((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
}

export function getDeadlineMeta(
  dueDate: string | null,
  status: TaskStatus,
  referenceDate: Date | string = new Date(),
): DeadlineMeta {
  if (status === "done") {
    return {
      label: "Completed",
      shortLabel: "Done",
      badgeClass: "bg-success-container text-on-success-container",
      dotClass: "bg-success",
      kind: "ontrack",
      isOverdue: false,
      isDueSoon: false,
    };
  }

  const diff = daysDiffFromToday(dueDate, referenceDate);
  if (diff === null) {
    return {
      label: "No due date",
      shortLabel: "No date",
      badgeClass:
        "bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant",
      dotClass: "bg-light-outline dark:bg-dark-outline",
      kind: "none",
      isOverdue: false,
      isDueSoon: false,
    };
  }

  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: `${abs} ${abs === 1 ? "day" : "days"} overdue`,
      shortLabel: `${abs}d overdue`,
      badgeClass: "bg-danger-container text-on-danger-container",
      dotClass: "bg-danger",
      kind: "overdue",
      isOverdue: true,
      isDueSoon: false,
    };
  }

  if (diff <= 2) {
    const label =
      diff === 0 ? "Due today" : `Due in ${diff} ${diff === 1 ? "day" : "days"}`;
    const shortLabel = diff === 0 ? "Due today" : `Due in ${diff}d`;
    return {
      label,
      shortLabel,
      badgeClass: "bg-warning-container text-on-warning-container",
      dotClass: "bg-warning",
      kind: "soon",
      isOverdue: false,
      isDueSoon: true,
    };
  }

  return {
    label: `Due in ${diff} days`,
    shortLabel: `Due in ${diff}d`,
    badgeClass: "bg-success-container text-on-success-container",
    dotClass: "bg-success",
    kind: "ontrack",
    isOverdue: false,
    isDueSoon: false,
  };
}

export function getRunningText(
  startDate: string | null,
  createdAt?: string,
  referenceDate: Date | string = new Date(),
): string {
  const effectiveDate = startDate || (createdAt ? createdAt.slice(0, 10) : null);
  const diff = daysDiffFromToday(effectiveDate, referenceDate);
  if (diff === null) return "Recently created";
  if (diff > 0) return `Starts in ${diff} ${diff === 1 ? "day" : "days"}`;
  const elapsed = Math.abs(diff);
  if (elapsed === 0) return "Started today";
  return `Started ${elapsed} ${elapsed === 1 ? "day" : "days"} ago`;
}

export function formatRelativeTime(
  isoDate: string,
  referenceNowMs?: number,
): string {
  const date = new Date(isoDate);
  const nowMs = referenceNowMs ?? Date.now();
  const diffMs = nowMs - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
