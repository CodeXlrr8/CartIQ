import { useState } from "react";
import Link from "next/link";
import { Badge, CountdownBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { formatINR } from "@/lib/format";
import { formatShortDate } from "@/lib/dates";
import { buildRefundNudgeMessage, evaluateRefundItem, getSortedReturnWatchlist } from "@/lib/guard";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { Order } from "@/lib/types";

export function Watchdog({orders, now}: {orders: Order[]; now: Date}) {
  const returns = getSortedReturnWatchlist(orders,now);
  const refunds = orders.map(o=>evaluateRefundItem(o,now)).filter(r=>r!==null)
    .sort((a,b)=>Number(a.status==="credited")-Number(b.status==="credited") ||
      (a.order.refund?.expectedBy ?? "9999").localeCompare(b.order.refund?.expectedBy ?? "9999"));
  const credit = useCartIQStore(s=>s.markRefundCredited);
  const addReceipt = useCartIQStore(s=>s.openReceiptDrawer);
  const [manual,setManual] = useState("");
  async function nudge(order: Order) {
    const message = buildRefundNudgeMessage(order);
    try {
      await navigator.clipboard.writeText(message);
      setManual(""); toast({title:"Support message copied",tone:"success"});
    } catch {
      setManual(order.id); toast({title:"Select and copy the support message below",tone:"warn"});
    }
  }
  return <>
    <section id="returns" className="scroll-mt-20 space-y-4">
      <h2 className="text-lg font-semibold tracking-tight text-cq-text">Return watchdog</h2>
      <Card>{!returns.length && <div className="flex flex-col items-center gap-3 py-6 text-center">
        <EmptyIllustration />
        <p className="text-sm text-cq-muted">No return windows to track.</p>
        <Button size="sm" onClick={addReceipt}>Add a receipt</Button>
      </div>}
        <ul className="divide-y divide-cq-border">{returns.map(({order,countdown})=><li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div><p className="text-sm font-medium text-cq-text">{order.items[0]?.name}</p><p className="mt-0.5 text-xs text-cq-muted">{order.store} · Deadline {formatShortDate(order.returnDeadline!)}</p></div>
          <CountdownBadge status={countdown}/>
        </li>)}</ul>
      </Card>
    </section>
    <section id="refunds" className="scroll-mt-20 space-y-4">
      <h2 className="text-lg font-semibold tracking-tight text-cq-text">Refund watchdog</h2>
      {!refunds.length && <div className="flex flex-col items-center gap-3 rounded-2xl border border-cq-border bg-cq-surface px-6 py-8 text-center">
        <EmptyIllustration />
        <p className="text-sm text-cq-muted">No refunds to track.</p>
        <Link href="/" className="rounded-lg border border-cq-border px-4 py-2 text-sm hover:bg-cq-border">View orders</Link>
      </div>}
      <div className="grid gap-4 lg:grid-cols-2">{refunds.map(({order,status,isOverdue,stepIndex,amount})=>{
        const expected = order.refund?.expectedBy;
        return <Card key={order.id} tone={isOverdue ? "red" : "default"} className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-semibold text-cq-text">{order.items[0]?.name}</p>
            <p className="mt-0.5 text-xs text-cq-muted">{order.store} · Expected {expected ? formatShortDate(expected) : "date unavailable"}</p></div>
            <Badge tone={isOverdue ? "red" : status==="credited" ? "green" : "neutral"}>{isOverdue ? "Overdue" : status==="credited" ? "Credited" : "Pending"}</Badge></div>
          <p className="text-lg font-bold">{formatINR(amount)}</p>
          <ol aria-label="Refund progress" className="grid grid-cols-3 gap-2 text-xs">{["Initiated","In transit","Credited"].map((step,i)=>
            <li key={step} aria-current={i===stepIndex ? "step" : undefined} className={"border-t-2 pt-1 "+(i<=stepIndex ? "border-cq-green text-cq-text" : "border-cq-border text-cq-muted")}>{step}</li>)}</ol>
          {status==="pending" && <div className="flex flex-wrap gap-2">
            {isOverdue && <Button size="sm" onClick={()=>nudge(order)}>Nudge support</Button>}
            <Button size="sm" onClick={()=>{credit(order.id);toast({title:"Refund marked credited",tone:"success"});}}>Mark credited</Button>
          </div>}
          {manual===order.id && status==="pending" && <textarea aria-label="Support follow-up message" readOnly className="w-full rounded-lg bg-cq-bg p-2 text-sm" rows={5} value={buildRefundNudgeMessage(order)} onFocus={e=>e.target.select()}/>}
        </Card>;
      })}</div>
    </section>
  </>;
}
