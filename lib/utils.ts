import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { TaskPriority, TaskStatus } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  blocked: "Blocked",
  done: "Done",
};

export const STATUS_ORDER: TaskStatus[] = [
  "todo",
  "in_progress",
  "in_review",
  "blocked",
  "done",
];

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export function getPriorityBadgeClass(priority: TaskPriority): string {
  switch (priority) {
    case "urgent":
      return "bg-danger-container text-on-danger-container";
    case "high":
      return "bg-warning-container text-on-warning-container";
    case "medium":
      return "bg-info-container text-on-info-container";
    case "low":
    default:
      return "bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant";
  }
}

export function getRoleBadgeClass(roleSlug?: string | null): string {
  switch (roleSlug) {
    case "admin":
      return "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container";
    case "manager":
      return "bg-info-container text-on-info-container";
    case "team_lead":
      return "bg-warning-container text-on-warning-container";
    case "member":
      return "bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface";
    case "viewer":
    default:
      return "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant";
  }
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function calculateLoggedHours(
  entries: Array<{ started_at: string; ended_at: string | null }>,
  nowMs: number = Date.now(),
): number {
  let totalMs = 0;
  for (const entry of entries) {
    const start = new Date(entry.started_at).getTime();
    const end = entry.ended_at ? new Date(entry.ended_at).getTime() : nowMs;
    if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
      totalMs += end - start;
    }
  }
  return Math.round((totalMs / 3_600_000) * 10) / 10;
}
