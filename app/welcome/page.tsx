"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

export default function WelcomePage() {
  const [showTour, setShowTour] = useState(true);

  // Check localStorage on mount
  useEffect(() => {
    const visited = typeof window !== "undefined" ? localStorage.getItem("cartiq-visited") : null;
    if (visited) {
      // Already visited, show dashboard instead
      window.location.href = "/";
      return;
    }
    // Mark as visited after a delay
    const timer = setTimeout(() => {
      try {
        localStorage.setItem("cartiq-visited", "1");
      } catch {}
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-cq-bg text-cq-text">
      <header className="border-b border-cq-border bg-cq-surface/80 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-4 py-6">
          <nav className="flex justify-between items-center">
            <Link href="/" className="font-semibold text-cq-text">CartIQ</Link>
            <Button variant="outline-red" size="sm" onClick={() => setShowTour(false)}>
              Skip
            </Button>
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto py-12">
        <div className="text-center">
          {/* Hero */}
          <div className="mb-8">
            <h1 className="text-4xl font-bold tracking-tight text-cq-text">
              Smart Shopping Intelligence
            </h1>
            <p className="mt-2 text-lg text-cq-muted">
              Before You Buy, After You Pay.
            </p>
          </div>

          {/* Product link input */}
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden="true" />}
            title="Paste a product URL"
            description="Enter any product URL to compare prices, catch fake hikes, and find the genuine low before you pay."
            action={<Button variant="primary">Try the demo</Button>}
          />

          {/* Module cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 pt-8">
            <div className="rounded-2xl border border-cq-border p-5 hover:bg-cq-surface/50 transition-colors">
              <div className="h-12 w-12 rounded-xl bg-cq-border/50 flex items-center justify-center mb-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-cq-green" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2v20M17 5H9.9l-1.4-1.4L5 21l1.4 1.4L12 17l6.3-6.3L17 5z"/>
                </svg>
              </div>
              <h3 className="font-semibold text-cq-text">Pre-Check</h3>
              <p className="text-sm text-cq-muted">Compare stores, catch fake hikes, and find the genuine low before you pay.</p>
            </div>

            <div className="rounded-2xl border border-cq-border p-5 hover:bg-cq-surface/50 transition-colors">
              <div className="h-12 w-12 rounded-xl bg-cq-border/50 flex items-center justify-center mb-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-cq-green" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <path d="M16 12s-2 4-2 8H4"/>
                  <path d="M8 12s2-4 2 8h4"/>
                </svg>
              </div>
              <h3 className="font-semibold text-cq-text">Vault</h3>
              <p className="text-sm text-cq-muted">Track orders, refunds and warranties in one place.</p>
            </div>

            <div className="rounded-2xl border border-cq-border p-5 hover:bg-cq-surface/50 transition-colors">
              <div className="h-12 w-12 rounded-xl bg-cq-border/50 flex items-center justify-center mb-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-cq-green" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </div>
              <h3 className="font-semibold text-cq-text">Post-Guard</h3>
              <p className="text-sm text-cq-muted">Post-purchase arbitrage alerts, return & refund tracking, and digital warranty vault.</p>
            </div>
          </div>
        </div>
      </main>

      {/* Privacy strip */}
      <div className="mt-8 border-t border-cq-border bg-cq-surface/50 px-4 py-3 text-sm text-cq-muted">
        Parsed on your device. No proprietary email needed.
      </div>
    </div>
  );
}