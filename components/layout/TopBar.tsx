"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatINR } from "@/lib/format";
import { useCartIQStore } from "@/lib/store";
import { Button } from "@/components/ui/Button";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { NotificationBell } from "./NotificationBell";

const KNOWN_DOMAINS = [
  "amazon.",
  "amzn.in/",
  "a.co/",
  "flipkart.",
  "croma.",
  "reliancedigital.",
  "myntra.",
  "blinkit.",
  "swiggy.",
  "zeptonow.",
];

export function looksLikeProductUrl(input: string): boolean {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("www.")) {
    return true;
  }
  return KNOWN_DOMAINS.some((domain) => trimmed.includes(domain));
}

export function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const hydrated = useCartIQStore((s) => s.hydrated);
  const orders = useCartIQStore((s) => s.orders);
  const searchQuery = useCartIQStore((s) => s.searchQuery);
  const setSearchQuery = useCartIQStore((s) => s.setSearchQuery);
  const setHighlightedOrderId = useCartIQStore((s) => s.setHighlightedOrderId);
  const openReceiptDrawer = useCartIQStore((s) => s.openReceiptDrawer);

  const [dropdownOpen, setDropdownOpen] = useState(false);

  const isUrl = looksLikeProductUrl(searchQuery);

  const matchingOrders = useMemo(() => {
    if (!hydrated) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q || isUrl) return [];
    return orders
      .filter((order) => {
        if (order.store.toLowerCase().includes(q)) return true;
        if (order.orderNo.toLowerCase().includes(q)) return true;
        return order.items.some(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            (item.variant?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 6);
  }, [hydrated, orders, searchQuery, isUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setDropdownOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [dropdownOpen]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    if (looksLikeProductUrl(trimmed)) {
      setDropdownOpen(false);
      router.push(`/pre-check?url=${encodeURIComponent(trimmed)}`);
      return;
    }
    if (matchingOrders.length > 0) {
      const first = matchingOrders[0];
      setHighlightedOrderId(first.id);
      setDropdownOpen(false);
      if (pathname !== "/") {
        router.push(`/?order=${encodeURIComponent(first.id)}`);
      }
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 h-16 border-b border-cq-border bg-cq-bg/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand mark */}
        <Link
          href="/"
          className="flex items-center gap-2 shrink-0 rounded-lg px-1 py-1"
          aria-label="CartIQ Home"
        >
          <span className="text-xl font-bold tracking-tight">
            <span className="text-cq-text">Cart</span>
            <span className="relative text-cq-red">
              IQ
              <span
                aria-hidden="true"
                className="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-cq-red align-top"
              />
            </span>
          </span>
        </Link>

        {/* Global search / URL analyzer bar */}
        <div ref={dropdownRef} className="relative min-w-0 flex-1 max-w-xl">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-cq-muted"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setDropdownOpen(false);
                  inputRef.current?.blur();
                }
              }}
              placeholder="Paste any product URL or search your orders..."
              aria-label="Paste any product URL or search your orders"
              className={cn(
                "h-10 w-full rounded-xl border border-cq-border bg-cq-surface pl-10 pr-7 sm:pr-20 text-sm text-cq-text placeholder:text-cq-muted",
                "transition-colors hover:border-cq-muted/40 focus:border-cq-red focus:outline-none"
              )}
            />
            <div className="absolute right-2.5 flex items-center gap-1.5">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setHighlightedOrderId(null);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="rounded-md p-1 text-cq-muted hover:text-cq-text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-cq-border bg-cq-bg px-1.5 py-0.5 text-[10px] font-medium text-cq-muted">
                Ctrl K
              </kbd>
            </div>
          </form>

          {/* Search dropdown */}
          {dropdownOpen && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-12 z-50 rounded-2xl border border-cq-border bg-cq-surface overflow-hidden">
              {isUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    router.push(
                      `/pre-check?url=${encodeURIComponent(searchQuery.trim())}`
                    );
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-cq-border/35 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <ExternalLink
                      className="h-4 w-4 text-cq-green shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-cq-text">
                        Analyze URL in Pre-Check
                      </p>
                      <p className="truncate text-xs text-cq-muted">
                        {searchQuery.trim()}
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 text-cq-muted shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ) : matchingOrders.length > 0 ? (
                <div className="divide-y divide-cq-border/70">
                  <div className="px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-cq-muted">
                    Matching Vault Orders
                  </div>
                  {matchingOrders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => {
                        setHighlightedOrderId(order.id);
                        setDropdownOpen(false);
                        if (pathname !== "/") {
                          router.push(`/?order=${encodeURIComponent(order.id)}`);
                        }
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-cq-border/35 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-cq-text">
                          {order.items[0]?.name ?? order.orderNo}
                        </p>
                        <p className="text-[11px] text-cq-muted">
                          {order.store} · {order.orderNo}
                        </p>
                      </div>
                      <span className="tabular text-xs font-semibold text-cq-text shrink-0">
                        {formatINR(order.total)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-cq-muted">
                  No matching orders found. Paste a product URL to run a Pre-Check.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="md"
            onClick={openReceiptDrawer}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            aria-label="Add Receipt"
            className="px-3 sm:px-4"
          >
            <span className="hidden sm:inline">Add Receipt</span>
            <span className="sm:hidden">Receipt</span>
          </Button>
          <ErrorBoundary compact section="Notifications">
            <NotificationBell />
          </ErrorBoundary>
        </div>
      </div>
    </header>
  );
}
