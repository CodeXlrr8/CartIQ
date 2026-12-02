import { Line, LineChart } from "recharts";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useCartIQStore } from "@/lib/store";
import { formatINR } from "@/lib/format";
import type { EvaluatedArbitrage } from "@/lib/guard";

export function Monitoring({ items, simulate }: {items: EvaluatedArbitrage[]; simulate: (orderId: string, itemIndex: number) => void}) {
  const history = useCartIQStore(s => s.priceHistory);
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Monitoring ({items.length})</h2>
    {!items.length && <p className="text-sm text-cq-muted">No items are waiting for a price drop.</p>}
    {items.map(({watch, order, itemName, productId, variantId}) => {
      const points = productId && variantId ? history[productId]?.[variantId]?.[order.store] : undefined;
      const trend = (points ?? []).filter(p => p.date >= order.orderDate.slice(0,10)).slice(-14)
        .map(p => ({price:p.inStock ? p.price : null}));
      if (!trend.length) trend.push({price:watch.paidPrice});
      trend.push({price:watch.livePrice});
      return <Card key={order.id+"-"+watch.itemIndex} className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h3 className="font-semibold">{itemName}</h3><p className="text-sm text-cq-muted">{order.store} · Paid {formatINR(watch.paidPrice)} · Current {formatINR(watch.livePrice)}</p></div>
        <LineChart width={90} height={30} data={trend} aria-label="Recent price trend"><Line dataKey="price" stroke="var(--cq-muted)" dot={false} strokeWidth={2} isAnimationActive={false}/></LineChart>
        <Button size="sm" disabled={watch.paidPrice<=0} onClick={()=>simulate(order.id,watch.itemIndex)}>Demo · Simulate price drop</Button>
      </Card>;
    })}
  </section>;
}
