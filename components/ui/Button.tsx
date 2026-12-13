import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "icon";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    const variantClasses = {
      primary:
        "bg-light-primary dark:bg-dark-primary text-white hover:bg-light-primary-container dark:hover:bg-dark-primary-container focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary",
      secondary:
        "bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container focus-visible:ring-2 focus-visible:ring-light-primary",
      ghost:
        "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:ring-2 focus-visible:ring-light-primary",
      danger:
        "bg-danger text-on-danger hover:opacity-90 focus-visible:ring-2 focus-visible:ring-danger",
      icon:
        "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:ring-2 focus-visible:ring-light-primary",
    };

    const sizeClasses = {
      sm: variant === "icon" ? "w-8 h-8" : "px-3 py-1.5 text-label-md",
      md: variant === "icon" ? "w-9 h-9" : "px-3.5 py-2 text-label-lg",
      lg: variant === "icon" ? "w-10 h-10" : "px-4 py-2.5 text-label-lg",
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 rounded font-body transition-colors duration-state-change ease-state-change focus-visible:outline-none disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
        style={
          variant === "primary"
            ? { ...props.style, color: "#ffffff" }
            : props.style
        }
      />
    );
  },
);
Button.displayName = "Button";
