"use client";

import { cn } from "@/lib/cn";

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  id,
  disabled = false,
  className,
}: ToggleProps) {
  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ?? "Toggle"}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
          "disabled:cursor-not-allowed disabled:opacity-50",
          checked
            ? "bg-cq-green/25 border-cq-green"
            : "bg-cq-bg border-cq-border"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none inline-block h-4 w-4 transform rounded-full transition-transform",
            checked
              ? "translate-x-5.5 bg-cq-green"
              : "translate-x-1 bg-cq-muted"
          )}
        />
      </button>
      {(label || description) && (
        <div className="flex flex-col">
          {label && (
            <span
              onClick={() => !disabled && onChange(!checked)}
              className="text-sm font-medium text-cq-text cursor-pointer select-none"
            >
              {label}
            </span>
          )}
          {description && (
            <span className="text-xs text-cq-muted">{description}</span>
          )}
        </div>
      )}
    </div>
  );
}
