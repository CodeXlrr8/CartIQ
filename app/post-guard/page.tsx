"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Monitoring } from "@/components/guard/Monitoring";
import { Watchdog } from "@/components/guard/Watchdog";
import { WarrantyVault } from "@/components/guard/WarrantyVault";
import { partitionArbitrageWatches } from "@/lib/guard";
import { AlertOctagon, Zap } from "lucide-react";
import { formatINR } from "@/lib/format";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { CountdownBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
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
    return <Skeleton className="h-72" />;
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

      {/* Active Arbitrage Alerts */}
      <section id="arbitrage" className="scroll-mt-20 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-cq-muted">
          Post-Buy Arbitrage Alerts ({activeAlerts.length})
        </h2>
        {!activeAlerts.length && <p className="text-sm text-cq-muted">No eligible price drops right now.</p>}
        {activeAlerts.map(({watch,order,itemName,savings,returnCountdown,productId,variantId,variantLabel}) => {
          const params = new URLSearchParams({product:productId ?? itemName, variant:variantId ?? variantLabel ?? ""});
          return (
            <Card key={`${watch.orderId}-${watch.itemIndex}`} tone="red">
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

      <Monitoring items={monitoring} simulate={simulate} />
      <Watchdog orders={orders} now={now} />
      <WarrantyVault orders={orders} now={now} />
    </div>
  );
}
