import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  tone?: "default" | "red" | "green" | "amber";
  interactive?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

const TONE_CLASSES: Record<NonNullable<CardProps["tone"]>, string> = {
  default: "bg-cq-surface border-cq-border",
  red: "cq-red-tint border",
  green: "cq-green-tint border",
  amber: "cq-amber-tint border",
};

const PADDING_CLASSES: Record<NonNullable<CardProps["padding"]>, string> = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

export function Card({
  children,
  className,
  tone = "default",
  interactive = false,
  padding = "md",
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border transition-colors",
        TONE_CLASSES[tone],
        PADDING_CLASSES[padding],
        interactive && "hover:bg-cq-text/[0.025] cursor-pointer",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
