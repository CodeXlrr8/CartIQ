import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variantStyle?: "filter" | "variant";
  children: ReactNode;
}

export function Pill({
  active = false,
  variantStyle = "filter",
  className,
  children,
  type = "button",
  ...props
}: PillProps) {
  if (variantStyle === "variant") {
    return (
      <button
        type={type}
        aria-pressed={active}
        className={cn(
          "relative inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors",
          active
            ? "border-cq-text bg-cq-surface text-cq-text"
            : "border-cq-border bg-cq-bg text-cq-muted hover:text-cq-text hover:border-cq-muted/50",
          className
        )}
        {...props}
      >
        {children}
        {active && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-cq-red"
          />
        )}
      </button>
    );
  }

  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
        active
          ? "border-cq-text bg-cq-text/10 text-cq-text"
          : "border-cq-border bg-cq-surface text-cq-muted hover:text-cq-text hover:bg-cq-border/40",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
