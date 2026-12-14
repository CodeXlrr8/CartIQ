import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/cn";

export interface TrendChipProps {
  /** Positive = the metric rose versus the previous period. */
  delta: number;
  format: (n: number) => string;
  /** "up" | "down" | "flat" — the good direction is always green. */
  good: "up" | "down" | "flat";
  /** Shown verbatim, e.g. "vs May". */
  caption: string;
  className?: string;
}

/**
 * Movement versus the previous period: the favourable direction is green,
 * the unfavourable one is muted grey. Mars Red stays reserved for alerts,
 * so a bad number never turns red here.
 */
export function TrendChip({ delta, format, good, caption, className }: TrendChipProps) {
  const dir = delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const positive = dir === good;
  const Icon = dir === "flat" ? Minus : dir === "up" ? ArrowUpRight : ArrowDownRight;

  return (
    <span
      className={cn(
        "inline-flex min-h-6 max-w-full flex-wrap items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular",
        positive ? "border-cq-green/40 bg-cq-green/12 text-cq-green" : "border-cq-border bg-cq-border/60 text-cq-muted",
        className
      )}
      title={dir === "flat" ? caption : `${dir === "up" ? "Up" : "Down"} ${format(Math.abs(delta))} ${caption}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {dir === "flat" ? "No change" : `${delta > 0 ? "+" : "−"}${format(Math.abs(delta))}`}
      <span className="font-normal opacity-80">{caption}</span>
    </span>
  );
}
