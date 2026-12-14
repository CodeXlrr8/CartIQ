import type { ReactNode } from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/cn";

export interface CardProps extends Omit<HTMLMotionProps<"div">, "children"> {
  children: ReactNode;
  tone?: "default" | "red" | "green" | "amber";
  interactive?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
  /** Primary sits lighter on the canvas; secondary recedes inside or below it. */
  variant?: "primary" | "secondary";
  /** Entrance delay in seconds so lists can stagger in once, on mount. */
  delay?: number;
}

const TONE_CLASSES: Record<NonNullable<CardProps["tone"]>, string> = {
  default: "",
  red: "cq-red-tint border",
  green: "cq-green-tint border",
  amber: "cq-amber-tint border",
};

/** 8px spacing scale: 16 / 24 / 32. */
const PADDING_CLASSES: Record<NonNullable<CardProps["padding"]>, string> = {
  none: "",
  sm: "p-4",
  md: "p-4 sm:p-6",
  lg: "p-8",
};

const SURFACE_CLASSES: Record<NonNullable<CardProps["variant"]>, string> = {
  primary:
    "bg-cq-surface border-cq-border",
  secondary: "bg-cq-bg/70 border-cq-border/70",
};

export function Card({
  children,
  className,
  tone = "default",
  interactive = false,
  padding = "md",
  variant = "primary",
  delay = 0,
  ...props
}: CardProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay, ease: "easeOut" }}
      className={cn(
        "min-w-0 rounded-2xl border transition-colors",
        tone === "default" ? SURFACE_CLASSES[variant] : TONE_CLASSES[tone],
        PADDING_CLASSES[padding],
        interactive && "hover:bg-cq-text/[0.025] cursor-pointer",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
