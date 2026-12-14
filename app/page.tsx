"use client";

import { useState } from "react";
import { startOfWeek } from "date-fns";
import { MonthlySpend, SpendPanels } from "@/components/vault/SpendPanels";
import { evaluateRefundItem } from "@/lib/guard";
import { Pill } from "@/components/ui/Pill";
import Link from "next/link";
import {
  ArrowRight,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
} from "lucide-react";
import { formatINR, getStoreMeta } from "@/lib/format";
import { formatShortDate, getCountdownStatus, toLocalISODate } from "@/lib/dates";
import {
  selectActiveReturnOrders,
  selectPendingRefunds,
  selectTotalSavedViaCartIQ,
  useCartIQStore,
} from "@/lib/store";
import { Badge, CountdownBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import Loading from "./loading";

export default function DashboardPage() {
  const hydrated = useCartIQStore((s) => s.hydrated);
  const rawOrders = useCartIQStore((s) => s.orders);
  const rawQuery = useCartIQStore((s) => s.searchQuery);
  const setSearchQuery = useCartIQStore((s) => s.setSearchQuery);
  const [category, setCategory] = useState("All");
  const rawWatches = useCartIQStore((s) => s.guardWatches);
  const rawSavings = useCartIQStore((s) => s.avoidedOverpaySavings);
  const highlightedOrderId = useCartIQStore((s) => s.highlightedOrderId);
  const openReceiptDrawer = useCartIQStore((s) => s.openReceiptDrawer);

  if (!hydrated) {
    return <Loading />;
  }

  const orders = Array.isArray(rawOrders) ? rawOrders : [];
  const guardWatches = Array.isArray(rawWatches) ? rawWatches : [];
  const avoidedOverpaySavings =
    typeof rawSavings === "number" && Number.isFinite(rawSavings)
      ? rawSavings
      : 0;
  const query = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";

  const totalSaved = selectTotalSavedViaCartIQ({
    avoidedOverpaySavings,
    guardWatches,
  });
  const activeReturns = selectActiveReturnOrders({ orders });
  const pendingRefunds = selectPendingRefunds({ orders });
  const now = new Date();
  const today = toLocalISODate(now);
  const weekStart = toLocalISODate(startOfWeek(now, { weekStartsOn: 1 }));
  const overdue = pendingRefunds.filter(
    (order) => evaluateRefundItem(order, now)?.isOverdue
  );
  const nextReturn = activeReturns
    .map((order) => getCountdownStatus(order.returnDeadline, now))
    .sort((a, b) => a.hoursLeft - b.hoursLeft)[0];
  const groups: Record<string, typeof orders> = {
    Today: [],
    "This week": [],
    Earlier: [],
  };
  const filtered = orders
    .filter(
      (order) =>
        (category === "All" || order.category === category) &&
        [
          order.store,
          order.orderNo,
          order.category,
          ...order.items.flatMap((i) => [i.name, i.variant]),
        ].some((value) => value?.toLowerCase().includes(query))
    )
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  for (const order of filtered) {
    const day = order.orderDate.slice(0, 10);
    groups[day === today ? "Today" : day >= weekStart ? "This week" : "Earlier"].push(
      order
    );
  }
  const pendingRefundAmount = pendingRefunds.reduce(
    (sum, o) => sum + (o.refund?.amount ?? 0),
    0
  );

  return (
    <div className="space-y-6 tabular">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-cq-text">
            Vault Dashboard
          </h1>
          <p className="mt-1 text-sm text-cq-muted">
            {orders.length} orders in your vault.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary" onClick={openReceiptDrawer}>
            + Add Receipt
          </Button>
          {[
            ["/pre-check", "Open Pre-Check"],
            ["/post-guard", "Open Post-Guard"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-cq-border bg-cq-surface px-4 text-sm hover:bg-cq-border"
            >
              {label}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>

      <ErrorBoundary section="KPI summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <ErrorBoundary section="Monthly spend" compact>
              <MonthlySpend orders={orders} />
            </ErrorBoundary>
          </Card>

          <Card>
            <p className="text-xs font-medium text-cq-muted">Saved via CartIQ</p>
            <p className="mt-2 tabular text-2xl font-bold text-cq-green">
              {formatINR(totalSaved)}
            </p>
            <p className="mt-1 text-xs text-cq-muted">
              Arbitrage drops + avoided fake hikes
            </p>
          </Card>

          <Card>
            <p className="text-xs font-medium text-cq-muted">
              Active Return Windows
            </p>
            <p className="mt-2 tabular text-2xl font-bold text-cq-amber">
              {activeReturns.length}
            </p>
            <p className="mt-1 text-xs text-cq-muted">
              {nextReturn ? "Next window · " + nextReturn.label : "No open windows"}
            </p>
          </Card>

          <Card tone={overdue.length > 0 ? "red" : "default"}>
            <p className="text-xs font-medium text-cq-muted">Pending Refunds</p>
            <p className="mt-2 tabular text-2xl font-bold text-cq-text">
              {formatINR(pendingRefundAmount)}
            </p>
            <p className="mt-1 text-xs text-cq-muted tabular">
              {pendingRefunds.length} awaiting credit · {overdue.length} overdue
            </p>
          </Card>
        </div>
      </ErrorBoundary>

      <ErrorBoundary section="Spending insights">
        <SpendPanels orders={orders} />
      </ErrorBoundary>

      <ErrorBoundary section="Smart order feed">
        <Card padding="none" className="overflow-hidden">
          <div className="space-y-3 border-b border-cq-border px-5 py-4">
            <h2 className="text-lg font-semibold">Smart Order Feed</h2>
            <div className="flex flex-wrap gap-2">
              {["All", "Electronics", "Fashion", "Groceries", "Subscriptions"].map(
                (c) => (
                  <Pill
                    key={c}
                    active={category === c}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </Pill>
                )
              )}
            </div>
          </div>
          {!filtered.length && (
            <div className="space-y-3 p-6">
              <p className="text-sm text-cq-muted">
                {orders.length
                  ? "No orders match this search and category."
                  : "Your vault is empty. Add a receipt to track your first order."}
              </p>
              {orders.length ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setCategory("All");
                    setSearchQuery("");
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button size="sm" onClick={openReceiptDrawer}>
                  Add a receipt
                </Button>
              )}
            </div>
          )}
          {Object.entries(groups)
            .filter(([, items]) => items.length)
            .map(([group, items]) => (
              <section key={group} className="divide-y divide-cq-border/70">
                <h3 className="bg-cq-bg px-5 py-2 text-xs font-semibold text-cq-muted">
                  {group}
                </h3>
                {items.map((order) => {
                  const meta = getStoreMeta(order.store);
                  const countdown = getCountdownStatus(order.returnDeadline);
                  const isHighlighted = highlightedOrderId === order.id;

                  return (
                    <details key={order.id} open={isHighlighted || undefined}>
                      <summary
                        className={`cursor-pointer flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                          isHighlighted ? "bg-cq-border/50" : ""
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cq-border bg-cq-bg text-xs font-bold text-cq-text">
                            {meta.code}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-cq-text">
                              {order.items[0]?.name ?? order.orderNo}
                              {order.items.length > 1
                                ? ` +${order.items.length - 1} more`
                                : ""}
                            </p>
                            <p className="mt-0.5 text-xs text-cq-muted tabular">
                              {order.store} · {formatShortDate(order.orderDate)} ·{" "}
                              {order.orderNo}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <Badge tone="neutral">{order.category}</Badge>
                          {order.returnDeadline && (
                            <CountdownBadge status={countdown} />
                          )}
                          {order.refund?.status === "pending" && (
                            <Badge
                              tone={
                                evaluateRefundItem(order, now)?.isOverdue
                                  ? "red"
                                  : "amber"
                              }
                              icon={
                                <RefreshCw
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              }
                            >
                              Refund Pending
                            </Badge>
                          )}
                          {order.refund?.status === "credited" && (
                            <Badge tone="green">Refund credited</Badge>
                          )}
                          {order.recurring && (
                            <Badge
                              tone="amber"
                              icon={
                                <TrendingDown
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              }
                            >
                              {order.recurring.cadence}
                            </Badge>
                          )}
                          {order.warranty && (
                            <Badge
                              tone="green"
                              icon={
                                <ShieldAlert
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              }
                            >
                              {order.warranty.months}m Warranty
                            </Badge>
                          )}
                          <span className="tabular text-sm font-bold text-cq-text ml-1">
                            {formatINR(order.total)}
                          </span>
                        </div>
                      </summary>
                      <div className="space-y-2 border-t border-cq-border px-5 py-4 text-sm">
                        {order.items.map((item, i) => (
                          <p key={i}>
                            {item.name}
                            {item.variant && " · " + item.variant} · {item.qty} ×{" "}
                            {formatINR(item.unitPrice, { decimals: true })}
                          </p>
                        ))}
                        {order.returnDeadline && (
                          <p>
                            Return deadline ·{" "}
                            {formatShortDate(order.returnDeadline)}
                          </p>
                        )}
                        {order.warranty && (
                          <p>
                            Warranty ends ·{" "}
                            {formatShortDate(order.warranty.expiresOn)}
                          </p>
                        )}
                        {order.refund && order.refund.status !== "none" && (
                          <p>Refund · {formatINR(order.refund.amount)}</p>
                        )}
                      </div>
                    </details>
                  );
                })}
              </section>
            ))}
        </Card>
      </ErrorBoundary>
    </div>
  );
}
