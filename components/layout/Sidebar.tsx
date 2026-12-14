"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Gauge,
  LayoutDashboard,
  Lock,
  SearchCheck,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { useCartIQStore } from "@/lib/store";
import { ModeToggle, useDataMode } from "./DataMode";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
    description: "Vault & spend",
  },
  {
    href: "/pre-check",
    label: "Pre-Check",
    icon: SearchCheck,
    description: "Before you buy",
  },
  {
    href: "/post-guard",
    label: "Post-Guard",
    icon: ShieldCheck,
    description: "After you pay",
  },
] as const;

interface BudgetUsage { used: number; limit: number; remaining: number; month: string }

function isValidBudgetUsage(
  body: unknown
): body is BudgetUsage & { configured: boolean } {
  if (typeof body !== "object" || body === null) return false;
  const record = body as Record<string, unknown>;
  if (typeof record.configured !== "boolean") return false;
  if (!record.configured) return true;
  return (
    typeof record.used === "number" &&
    Number.isFinite(record.used) &&
    typeof record.limit === "number" &&
    Number.isFinite(record.limit) &&
    typeof record.remaining === "number" &&
    Number.isFinite(record.remaining)
  );
}

/** Remaining live budget in the sidebar footer; refreshes after every live lookup. */
function LiveBudget() {
  const mode = useDataMode();
  const pathname = usePathname();
  const collapsed = useCartIQStore((s) => s.sidebarCollapsed);
  const [budget, setBudget] = useState<BudgetUsage & { configured: boolean }>();
  useEffect(() => {
    if (mode !== "live") return;
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/quota", { cache: "no-store" });
        if (!response.ok) return;
        const body: unknown = await response.json();
        if (active && isValidBudgetUsage(body)) setBudget(body);
      } catch { /* The meter is informational only. */ }
    }
    void load();
    const refresh = () => void load();
    window.addEventListener("cartiq:quota", refresh);
    return () => { active = false; window.removeEventListener("cartiq:quota", refresh); };
  }, [mode, pathname]);
  if (mode !== "live" || !budget?.configured || !budget.limit) return null;
  const pct = budget.limit > 0 ? Math.min(100, Math.round((budget.used / budget.limit) * 100)) : 0;
  if (collapsed) return (
    <div title={`${budget.remaining} of ${budget.limit} live lookups left this month`}
      className="flex h-10 items-center justify-center rounded-xl border border-cq-border bg-cq-surface text-[11px] font-medium text-cq-muted tabular">
      {budget.remaining}
    </div>
  );
  return (
    <div className="rounded-xl border border-cq-border bg-cq-surface px-3 py-2.5">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-cq-text">
        <span className="flex items-center gap-2"><Gauge className="h-3.5 w-3.5 text-cq-amber" aria-hidden /> Live budget</span>
        <span className="tabular text-cq-muted">{budget.remaining}/{budget.limit}</span>
      </div>
      <div role="meter" aria-label="Live budget used" aria-valuemin={0} aria-valuemax={budget.limit} aria-valuenow={budget.used}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-cq-border">
        <div className={cn("h-full rounded-full", pct >= 80 ? "bg-cq-red" : "bg-cq-amber")} style={{ width: pct + "%" }} />
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-cq-muted">{budget.used} used · {budget.remaining} left this month</p>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const collapsed = useCartIQStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useCartIQStore((s) => s.toggleSidebar);

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "no-print hidden md:flex flex-col justify-between shrink-0 border-r border-cq-border bg-cq-bg transition-[width] duration-200",
        "sticky top-16 h-[calc(100vh-4rem)]",
        collapsed ? "w-[72px]" : "w-[240px]"
      )}
    >
      <div className="flex flex-col gap-1 p-3">
        <div className="mb-2 flex items-center justify-end">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-cq-border bg-cq-surface text-cq-muted hover:text-cq-text hover:bg-cq-border/40 transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                  active
                    ? "bg-cq-surface text-cq-text"
                    : "text-cq-muted hover:text-cq-text hover:bg-cq-surface/60"
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-cq-red"
                  />
                )}
                <Icon
                  className={cn(
                    "h-5 w-5 shrink-0",
                    active ? "text-cq-text" : "text-cq-muted group-hover:text-cq-text"
                  )}
                  aria-hidden="true"
                />
                {!collapsed && (
                  <div className="min-w-0">
                    <div
                      className={cn(
                        "text-sm leading-tight",
                        active ? "font-semibold text-cq-text" : "font-medium"
                      )}
                    >
                      {item.label}
                    </div>
                    <div className="text-[11px] text-cq-muted truncate">
                      {item.description}
                    </div>
                  </div>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer: privacy chip + reset demo data */}
      <div className="border-t border-cq-border p-3 space-y-2.5">
        <ErrorBoundary compact section="Data mode">
          <ModeToggle />
          <LiveBudget />
        </ErrorBoundary>
        {!collapsed ? (
          <div className="rounded-xl border border-cq-border bg-cq-surface px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-cq-text">
              <Lock className="h-3.5 w-3.5 text-cq-green shrink-0" aria-hidden="true" />
              <span>Local-first privacy</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-cq-muted">
              Local-first. No @cartiq email needed.
            </p>
          </div>
        ) : (
          <div
            title="Local-first. No @cartiq email needed."
            className="flex h-10 items-center justify-center rounded-xl border border-cq-border bg-cq-surface text-cq-green"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
          </div>
        )}

        {/* Guided tour button removed - welcome page handles tour flow */}
      </div>
    </aside>
  );
}
