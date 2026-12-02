"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToastStore } from "@/lib/toast";
import { cn } from "@/lib/cn";

export function ToastViewport() {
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
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-2xl border bg-cq-surface px-4 py-3 text-cq-text",
                tone === "error"
                  ? "border-cq-red"
                  : tone === "warn"
                  ? "border-cq-amber"
                  : tone === "success"
                  ? "border-cq-green"
                  : "border-cq-border"
              )}
            >
              <span className="mt-0.5 shrink-0">
                {tone === "success" && (
                  <CheckCircle2 className="h-4 w-4 text-cq-green" aria-hidden="true" />
                )}
                {tone === "warn" && (
                  <AlertCircle className="h-4 w-4 text-cq-amber" aria-hidden="true" />
                )}
                {tone === "error" && (
                  <AlertCircle className="h-4 w-4 text-cq-red" aria-hidden="true" />
                )}
                {tone === "default" && (
                  <Info className="h-4 w-4 text-cq-muted" aria-hidden="true" />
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
