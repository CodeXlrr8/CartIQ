"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToastStore } from "@/lib/toast";
import { cn } from "@/lib/cn";

export function ToastViewport() {
  const reduced = useReducedMotion();
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="no-print pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 md:bottom-5 md:right-5"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const tone = item.tone ?? "default";
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-2xl border bg-cq-surface px-4 py-3 text-cq-text",
                "tabular shadow-sm shadow-cq-bg/50",
                tone === "error"
                  ? "border-cq-red"
                  : tone === "warn"
                  ? "border-cq-amber"
                  : tone === "success"
                  ? "border-cq-green"
                  : "border-cq-border"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  tone === "success" && "cq-green-tint",
                  tone === "warn" && "cq-amber-tint",
                  tone === "error" && "cq-red-tint",
                  tone === "default" && "bg-cq-border/60"
                )}
              >
                {tone === "success" && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-cq-green" />
                )}
                {tone === "warn" && (
                  <AlertCircle className="h-3.5 w-3.5 text-cq-amber" />
                )}
                {tone === "error" && (
                  <AlertCircle className="h-3.5 w-3.5 text-cq-red" />
                )}
                {tone === "default" && (
                  <Info className="h-3.5 w-3.5 text-cq-muted" />
                )}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-cq-text">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs text-cq-muted">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded-lg p-1 text-cq-muted hover:text-cq-text hover:bg-cq-border/40"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
