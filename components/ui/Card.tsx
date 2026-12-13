import React from "react";
import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ className, interactive = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md",
        interactive &&
          "hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change cursor-pointer",
        className,
      )}
      {...props}
    />
  );
}

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  dotClass?: string;
}

export function Badge({ className, dotClass, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-body text-label-md tabular-nums whitespace-nowrap shrink-0",
        className,
      )}
      {...props}
    >
      {dotClass && (
        <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", dotClass)} aria-hidden="true" />
      )}
      {children}
    </span>
  );
}
