import { cn } from "@/lib/cn";

export interface ProgressBarProps {
  value: number; // 0 to 100
  tone?: "green" | "amber" | "red" | "muted";
  height?: "sm" | "md";
  ariaLabel?: string;
  className?: string;
}

const FILL_CLASSES: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  green: "bg-cq-green",
  amber: "bg-cq-amber",
  red: "bg-cq-red",
  muted: "bg-cq-muted/50",
};

export function ProgressBar({
  value,
  tone = "green",
  height = "md",
  ariaLabel,
  className,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={cn(
        "w-full overflow-hidden rounded-full bg-cq-bg border border-cq-border",
        height === "sm" ? "h-1.5" : "h-2.5",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300",
          FILL_CLASSES[tone]
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
