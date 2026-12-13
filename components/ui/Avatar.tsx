import React from "react";
import Image from "next/image";
import { cn, getInitials } from "@/lib/utils";

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  className?: string;
}

const SIZE_MAP = {
  xs: { cls: "w-6 h-6 text-[10px]", px: 24 },
  sm: { cls: "w-7 h-7 text-[11px]", px: 28 },
  md: { cls: "w-8 h-8 text-label-md", px: 32 },
  lg: { cls: "w-12 h-12 text-title-md", px: 48 },
  xl: { cls: "w-14 h-14 text-headline-md", px: 56 },
  "2xl": { cls: "w-20 h-20 text-headline-lg", px: 80 },
};

export function Avatar({ src, name, size = "md", className }: AvatarProps) {
  const cfg = SIZE_MAP[size];

  if (src) {
    return (
      <Image
        src={src}
        alt={name}
        title={name}
        width={cfg.px}
        height={cfg.px}
        unoptimized
        className={cn(
          "rounded-full object-cover object-[center_20%] shrink-0 border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container",
          cfg.cls,
          className,
        )}
      />
    );
  }

  return (
    <span
      title={name}
      aria-label={name}
      className={cn(
        "rounded-full shrink-0 inline-flex items-center justify-center font-body font-semibold bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant",
        cfg.cls,
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
