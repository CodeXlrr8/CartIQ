import type { ReactNode } from "react";
import { Card } from "./Card";
import { cn } from "@/lib/cn";

/**
 * Small inline illustration: a dashed report card with a price sparkline.
 * Decorative only — screen readers announce the title and description.
 */
export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 84"
      width="120"
      height="84"
      fill="none"
      aria-hidden="true"
      className={cn("text-cq-border", className)}
    >
      <rect
        x="14"
        y="4"
        width="92"
        height="76"
        rx="10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="5 5"
      />
      <path
        d="M30 72l12-7 9 5 11-9 14 7"
        stroke="var(--cq-muted)"
        strokeOpacity="0.6"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="76" cy="68" r="3" fill="var(--cq-green)" fillOpacity="0.85" />
    </svg>
  );
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card
      padding="none"
      className={cn(
        "flex flex-col items-center justify-center text-center py-12 px-6",
        className
      )}
    >
      <div className="relative mb-4">
        <EmptyIllustration />
        <span className="absolute left-1/2 top-3 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-xl border border-cq-border bg-cq-surface text-cq-muted">
          {icon}
        </span>
      </div>
      <h3 className="text-base font-semibold text-cq-text">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-cq-muted">{description}</p>
      {action && <div className="mt-4 max-w-full">{action}</div>}
    </Card>
  );
}
