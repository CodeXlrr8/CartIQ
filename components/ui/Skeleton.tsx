import { cn } from "@/lib/cn";

/** Layout-matched shimmer block; the sweep is disabled under prefers-reduced-motion. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden rounded-xl bg-cq-border/60",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-[cq-shimmer_300ms_ease-out]",
        "after:bg-gradient-to-r after:from-transparent after:via-cq-text/[0.05] after:to-transparent",
        className
      )}
    />
  );
}
