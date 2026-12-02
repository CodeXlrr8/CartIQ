import type { ReactNode } from "react";
import { Card } from "./Card";
import { cn } from "@/lib/cn";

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
      className={cn(
        "flex flex-col items-center justify-center text-center py-12 px-6",
        className
      )}
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-cq-border bg-cq-bg text-cq-muted">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-cq-text">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-cq-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
