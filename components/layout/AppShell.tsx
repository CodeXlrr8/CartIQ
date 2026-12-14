"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { Lock, RotateCcw } from "lucide-react";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { ReceiptEditor } from "@/components/vault/ReceiptEditor";
import { Drawer } from "@/components/ui/Drawer";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { ToastViewport } from "@/components/ui/Toast";
import { ModeToggle } from "./DataMode";
import { MobileTabs } from "./MobileTabs";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

function ReceiptDeepLink() {
  const requested = useSearchParams().get("add") === "1";
  const open = useCartIQStore(s => s.openReceiptDrawer);
  useEffect(() => {
    if (requested) open();
  }, [requested, open]);
  return null;
}

function ReceiptDrawer() {
  const open = useCartIQStore((s) => s.receiptDrawerOpen);
  const close = useCartIQStore((s) => s.closeReceiptDrawer);

  return (
    <Drawer
      open={open}
      onClose={close}
      title="Add Receipt to Vault"
      subtitle="Paste an order confirmation, then review the details."
      footer={
        <div className="flex items-center justify-between gap-3 text-xs text-cq-muted">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-cq-green" aria-hidden="true" />
            Parsed on your device. Raw text is never stored.
          </span>
        </div>
      }
    >
      {open && <ReceiptEditor />}
    </Drawer>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const openReceiptDrawer = useCartIQStore((s) => s.openReceiptDrawer);
  const markHydrated = useCartIQStore((s) => s.markHydrated);
  const resetDemoData = useCartIQStore((s) => s.resetDemoData);

  // Ensure client hydration flag flips even when no persisted key exists yet
  useEffect(() => {
    markHydrated();
  }, [markHydrated]);

  // Support `?add=1` deep link and `A` keyboard shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === "a") {
        e.preventDefault();
        openReceiptDrawer();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openReceiptDrawer]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-cq-bg text-cq-text flex flex-col">
        <TopBar />
        <div className="mx-auto flex w-full max-w-[1440px] flex-1">
          <Sidebar />
          <main className="min-w-0 flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 md:pb-8">
            <ErrorBoundary section="Page content">{children}</ErrorBoundary>
            {/* Mobile-only footer privacy + reset action */}
            <footer className="no-print mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-cq-border pt-4 text-xs text-cq-muted md:hidden">
              <ErrorBoundary compact section="Data mode">
                <ModeToggle />
              </ErrorBoundary>
              <Lock className="h-3.5 w-3.5 shrink-0 text-cq-green" aria-hidden="true" />
              <span>Local-first. No @cartiq email needed.</span>
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  toast({
                    title: "Demo data reset",
                    description: "Restored fresh seeded data.",
                    tone: "success",
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cq-border bg-cq-surface px-2.5 py-1.5 text-cq-text"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset demo data
              </button>
            </footer>
          </main>
        </div>
        <MobileTabs />
        <Suspense fallback={null}><ReceiptDeepLink /></Suspense>
        <ReceiptDrawer />
        <ToastViewport />
      </div>
    </MotionConfig>
  );
}
