import type { ReactNode } from "react";
import { CheckCircle2, Clock, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CountdownStatus } from "@/lib/dates";

export type BadgeTone = "neutral" | "green" | "amber" | "red";

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  icon?: ReactNode;
  pulsingDot?: boolean;
  className?: string;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral: "bg-cq-border/60 text-cq-muted border-cq-border",
  green: "bg-cq-green/12 text-cq-green border-cq-green/40",
  amber: "bg-cq-amber/12 text-cq-amber border-cq-amber/40",
  red: "bg-cq-red/12 text-cq-red border-cq-red/45",
};

export function Badge({
  children,
  tone = "neutral",
  icon,
  pulsingDot = false,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold leading-4 tabular",
        TONE_STYLES[tone],
        className
      )}
    >
      {pulsingDot && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="animate-[ping_300ms_ease-out_2] absolute inline-flex h-full w-full rounded-full bg-cq-amber opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-cq-amber" />
        </span>
      )}
      {!pulsingDot && <span className="shrink-0 inline-flex" aria-hidden>{icon ?? (tone==="green" ? <CheckCircle2 size={12}/> : tone==="red" ? <TriangleAlert size={12}/> : <Info size={12}/>)}</span>}
      <span>{children}</span>
    </span>
  );
}

export type VerdictKind = "Buy Now" | "Wait" | "Avoid";

export function VerdictBadge({
  verdict,
  size = "md",
  className,
}: {
  verdict: VerdictKind;
  size?: "sm" | "md";
  className?: string;
}) {
  const config: Record<
    VerdictKind,
    { tone: BadgeTone; icon: ReactNode }
  > = {
    "Buy Now": {
      tone: "green",
      icon: <CheckCircle2 className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />,
    },
    Wait: {
      tone: "amber",
      icon: <Clock className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />,
    },
    Avoid: {
      tone: "red",
      icon: <ShieldAlert className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />,
    },
  };

  const current = config[verdict];
  return (
    <Badge
      tone={current.tone}
      icon={current.icon}
      className={cn(
        size === "md" && "px-3",
        className
      )}
    >
      {verdict}
    </Badge>
  );
}

export function CountdownBadge({
  status,
  className,
}: {
  status: CountdownStatus;
  className?: string;
}) {
  if (status.tier === "none") {
    return (
      <Badge tone="neutral" className={cn("font-medium", className)}>
        {status.label}
      </Badge>
    );
  }

  const toneMap: Record<Exclude<CountdownStatus["tier"], "none">, BadgeTone> = {
    neutral: "neutral",
    warn: "amber",
    urgent: "amber",
    overdue: "red",
  };

  // Every tier stays one legible row: bold label, tier colour, and an icon
  // (or the pulsing dot for urgent) that reads at a glance.
  return (
    <Badge
      tone={toneMap[status.tier]}
      pulsingDot={status.tier === "urgent"}
      icon={
        status.tier === "overdue" ? (
          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
        ) : status.tier !== "urgent" ? (
          <Clock className="h-3 w-3" aria-hidden="true" />
        ) : undefined
      }
      className={cn(
        "font-semibold",
        status.tier === "neutral" && "text-cq-text/85",
        status.tier === "overdue" && "border-cq-red/60",
        className
      )}
    >
      {status.label}
    </Badge>
  );
}
