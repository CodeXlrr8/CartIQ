import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  variantStyle?: "filter" | "variant";
  children: ReactNode;
}

/** Shared press/disabled behaviour so every pill settles the same way as Button. */
const PRESS_CLASSES =
  "max-w-full whitespace-normal [overflow-wrap:anywhere] transition-all duration-150 enabled:active:scale-[0.97] enabled:hover:border-cq-muted disabled:opacity-50 disabled:cursor-not-allowed";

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
          "relative inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium",
          PRESS_CLASSES,
          active
            ? "border-cq-text bg-cq-surface text-cq-text"
            : "border-cq-border bg-cq-bg text-cq-muted enabled:hover:text-cq-text",
          className
        )}
        {...props}
      >
        {children}
        {active && (
          <span
            aria-hidden="true"
            className="absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-cq-text"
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
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
        PRESS_CLASSES,
        active
          ? "border-cq-text bg-cq-text/10 text-cq-text"
          : "border-cq-border bg-cq-surface text-cq-muted enabled:hover:text-cq-text enabled:hover:bg-cq-border/40",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
