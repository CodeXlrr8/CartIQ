import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { Sparkline } from "@/components/ui/Sparkline";
import { useCartIQStore } from "@/lib/store";
import { formatINR } from "@/lib/format";
import type { EvaluatedArbitrage } from "@/lib/guard";

export function Monitoring({ items, simulate }: {items: EvaluatedArbitrage[]; simulate: (orderId: string, itemIndex: number) => void}) {
  const history = useCartIQStore(s => s.priceHistory);
  const addReceipt = useCartIQStore(s => s.openReceiptDrawer);
  return <section className="space-y-4">
    <h2 className="text-lg font-semibold tracking-tight text-cq-text">Monitoring ({items.length})</h2>
    {!items.length && <div className="flex flex-col items-center gap-3 rounded-2xl border border-cq-border bg-cq-surface px-6 py-8 text-center">
      <EmptyIllustration />
      <p className="text-sm text-cq-muted">No items are waiting for a price drop.</p>
      <Button size="sm" onClick={addReceipt}>Add a receipt</Button>
    </div>}
    {items.map(({watch, order, itemName, productId, variantId},index) => {
      const points = productId && variantId ? history[productId]?.[variantId]?.[order.store] : undefined;
      const trend = (points ?? []).filter(p => p.date >= order.orderDate.slice(0,10)).slice(-14)
        .map(p => ({price:p.inStock ? p.price : null}));
      if (!trend.length) trend.push({price:watch.paidPrice});
      trend.push({price:watch.livePrice});
      const prices = trend.map(point => point.price);
      return <Card key={order.id+"-"+watch.itemIndex} delay={Math.min(index+1,4)*0.04} padding="sm" className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0"><h3 className="text-sm font-semibold text-cq-text">{itemName}</h3><p className="mt-0.5 text-xs text-cq-muted">{order.store} · Paid {formatINR(watch.paidPrice)} · Current {formatINR(watch.livePrice)}</p></div>
        <Sparkline points={prices} color="var(--cq-green)" label={`Recent price trend for ${itemName}`} className="h-[30px] w-[90px] shrink-0" />
        <Button size="sm" disabled={watch.paidPrice<=0} onClick={()=>simulate(order.id,watch.itemIndex)}>Demo · Simulate price drop</Button>
      </Card>;
    })}
  </section>;
}
