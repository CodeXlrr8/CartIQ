"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Monitoring } from "@/components/guard/Monitoring";
import { Watchdog } from "@/components/guard/Watchdog";
import { WarrantyVault } from "@/components/guard/WarrantyVault";
import { partitionArbitrageWatches } from "@/lib/guard";
import { AlertOctagon, ArrowRight, Zap } from "lucide-react";
import { formatINR } from "@/lib/format";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { CountdownBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Skeleton } from "@/components/ui/Skeleton";

export default function PostGuardPage() {
  const hydrated = useCartIQStore((s) => s.hydrated);
  const orders = useCartIQStore((s) => s.orders);
  const guardWatches = useCartIQStore((s) => s.guardWatches);
  const simulatePriceDrop = useCartIQStore((s) => s.simulatePriceDrop);

  const dismiss = useCartIQStore(s=>s.dismissGuardWatch);
  const [now,setNow] = useState(()=>new Date());
  useEffect(()=>{
    const timer = window.setInterval(()=>setNow(new Date()),30000);
    return ()=>window.clearInterval(timer);
  },[]);
  useEffect(()=>{
    if (hydrated && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  },[hydrated]);

  if (!hydrated) {
    return <div className="space-y-6" role="status">
      <span className="sr-only">Loading Post-Guard</span>
      <div className="space-y-2"><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
      <Skeleton className="h-48" />
    </div>;
  }

  const { activeAlerts, monitoring } = partitionArbitrageWatches(guardWatches,orders,now);
  function simulate(orderId?: string,itemIndex?:number) {
    const count = simulatePriceDrop(orderId,itemIndex);
    toast({title: count ? "Price drop simulated" : "No eligible items to simulate",
      description: count ? count+" new price-drop alert"+(count===1 ? "" : "s") : undefined,
      tone: count ? "warn" : "default"});
  }

  return (
    <div className="space-y-6 tabular [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-cq-text">
            Post-Guard Protection
          </h1>
          <p className="mt-1 text-sm text-cq-muted">
            Post-purchase arbitrage alerts, return &amp; refund tracking, and
            digital warranty vault.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Zap className="h-3.5 w-3.5 text-cq-amber" aria-hidden="true" />}
          disabled={!monitoring.some(item=>item.watch.paidPrice>0)}
          onClick={()=>simulate()}
        >
          Demo · Simulate price drop
        </Button>
      </div>

      <ErrorBoundary section="Post-Buy Arbitrage Alerts">
      {/* Active Arbitrage Alerts */}
      <section id="arbitrage" className="scroll-mt-20 space-y-4">
        <h2 className="text-lg font-semibold tracking-tight text-cq-text">
          Post-Buy Arbitrage Alerts ({activeAlerts.length})
        </h2>
        {!activeAlerts.length && <div className="flex flex-col items-center gap-3 rounded-2xl border border-cq-border bg-cq-surface px-6 py-10 text-center">
          <EmptyIllustration />
          <p className="text-sm text-cq-muted">No eligible price drops right now.</p>
          <Link href="/pre-check" className="inline-flex h-9 items-center gap-2 rounded-xl border border-cq-border bg-cq-bg px-4 text-sm text-cq-text transition-colors hover:bg-cq-border">
            Run a Pre-Check<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>}
        {activeAlerts.map(({watch,order,itemName,savings,returnCountdown,productId,variantId,variantLabel}, index) => {
          const params = new URLSearchParams({product:productId ?? itemName, variant:variantId ?? variantLabel ?? ""});
          return (
            <Card key={`${watch.orderId}-${watch.itemIndex}`} tone="red" delay={Math.min(index, 5) * 0.05}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-cq-red" aria-hidden="true" />
                    <span className="text-sm font-semibold text-cq-text">
                      {itemName}
                    </span>
                    <CountdownBadge status={{...returnCountdown,label:"Return window closes in "+returnCountdown.hoursLeft+"h"}} />
                  </div>
                  <p className="text-sm text-cq-muted tabular">
                    You paid {formatINR(watch.paidPrice)}, now{" "}
                    <span className="font-semibold text-cq-text">
                      {formatINR(watch.livePrice)}
                    </span>{" "}
                    (save{" "}
                    <span className="font-semibold text-cq-green">
                      {formatINR(savings)}
                    </span>
                    )
                  </p>
                </div>
                <p className="text-xs text-cq-muted">{order.store} · {variantLabel ?? order.orderNo}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <Link className="rounded-lg bg-cq-red px-3 py-2 text-xs font-semibold" href={"/pre-check?"+params}>Compare &amp; Reorder</Link>
                  <Button size="sm" onClick={()=>dismiss(order.id,watch.itemIndex)}>Dismiss</Button>
                </div>
              </div>
            </Card>
          );
        })}
      </section>
      </ErrorBoundary>

      <ErrorBoundary section="Price monitoring">
        <Monitoring items={monitoring} simulate={simulate} />
      </ErrorBoundary>
      <ErrorBoundary section="Returns and refunds">
        <Watchdog orders={orders} now={now} />
      </ErrorBoundary>
      <ErrorBoundary section="Warranty vault">
        <WarrantyVault orders={orders} now={now} />
      </ErrorBoundary>
    </div>
  );
}
