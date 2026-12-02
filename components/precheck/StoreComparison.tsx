import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { formatINR } from "@/lib/format";
import { computeNetEffectivePrice } from "@/lib/pricing";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { Product, StoreOffer, Variant } from "@/lib/types";

export function StoreComparison({ offers, product, variant, includeOffers }: { includeOffers: boolean; offers: StoreOffer[]; product: Product; variant: Variant }) {
  const [store, setStore] = useState<string | undefined>(() => offers.filter(o => o.inStock).sort((a,b) => computeNetEffectivePrice(a).netEffective - computeNetEffectivePrice(b).netEffective)[0]?.store);
  const [overrides, setOverrides] = useState<Record<string,string>>({});
  const [alertOffer, setAlertOffer] = useState<StoreOffer | null>(null);
  const [target, setTarget] = useState("");
  const addAlert = useCartIQStore(s => s.addPriceAlert);
  const rows = offers.map(offer => {
    const index = includeOffers ? overrides[offer.store] ?? "auto" : "-1";
    return { offer, breakdown: computeNetEffectivePrice(offer, index === "auto" ? undefined : Number(index)) };
  }).sort((a,b) => Number(b.offer.inStock)-Number(a.offer.inStock) || a.breakdown.netEffective-b.breakdown.netEffective);
  const selected = rows.find(row => row.offer.store === store) ?? rows[0];
  if (!selected) return <Card><h3 className="font-semibold">Compare stores</h3><p className="mt-2 text-sm text-cq-muted">No store offers for this variant yet.</p></Card>;
  const { offer, breakdown } = selected;
  const field = "mt-1 block w-full rounded-lg border border-cq-border bg-cq-bg px-3 py-2 text-sm";
  return <>
    <Card>
      <details><summary className="cursor-pointer font-semibold">Net effective price · {formatINR(breakdown.netEffective)}</summary>
        <div className="my-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-cq-muted">Store<select className={field} value={offer.store} onChange={e => setStore(e.target.value)}>{offers.map(o => <option key={o.store}>{o.store}</option>)}</select></label>
          <label className="text-xs text-cq-muted">Bank or UPI offer<select className={field} disabled={!includeOffers} value={includeOffers ? overrides[offer.store] ?? "auto" : "-1"} onChange={e => setOverrides({...overrides,[offer.store]:e.target.value})}>
            <option value="auto">Auto-pick best offer</option><option value="-1">No offer</option>
            {offer.bankOffers.map((bank,i) => <option key={bank.label} value={i}>{bank.label}</option>)}</select></label>
        </div>
        <dl className="space-y-2 text-sm">{Object.entries({"Base price":offer.price,"Delivery fee":offer.deliveryFee,"Platform fee":offer.platformFee,"Bank discount":-breakdown.bankDiscount,"Net effective price":breakdown.netEffective}).map(([label,value]) =>
          <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd>{formatINR(value)}</dd></div>)}</dl>
      </details>
    </Card>
    <Card><h3 className="mb-4 text-lg font-semibold">Compare stores</h3>
      <table className="block w-full text-left text-sm xl:table"><thead className="hidden text-xs text-cq-muted xl:table-header-group"><tr>{["Store","Base price","Effective price","Seller rating","Stock","Alert"].map(s => <th className="p-2" key={s}>{s}</th>)}</tr></thead>
        <tbody className="grid gap-3 sm:grid-cols-2 xl:table-row-group">{rows.map(({offer:o,breakdown:b}) => {
          const best = o.inStock && b.netEffective === rows[0].breakdown.netEffective;
          return <tr key={o.store} className={"block rounded-xl border p-3 xl:table-row xl:border-x-0 " + (best ? "border-cq-green/50 bg-cq-green/10" : "border-cq-border")}>
            <th scope="row" className="block py-2 xl:table-cell xl:p-2">{o.store}{best && <small className="block text-cq-green">Best deal</small>}</th>
            {Object.entries({"Base price":formatINR(o.price),"Effective price":formatINR(b.netEffective),"Seller rating":o.sellerRating.toFixed(1)+"/5","Stock":o.inStock?"In stock":"Out of stock"}).map(([label,value]) => <td key={label} className="flex justify-between gap-1 py-1 xl:table-cell xl:p-2"><span className="text-cq-muted xl:hidden">{label}</span>{value}</td>)}
            <td className="block pt-3 xl:table-cell xl:p-2"><Button size="sm" onClick={() => { setTarget(String(Math.round(b.netEffective*.95))); setAlertOffer(o); }}>Set Target Price Alert</Button></td>
          </tr>;
        })}</tbody>
      </table>
    </Card>
    <Modal open={!!alertOffer} onClose={() => setAlertOffer(null)} title="Set Target Price Alert" subtitle={[product.title,variant.label,alertOffer?.store].filter(Boolean).join(" · ")}>
      <form className="space-y-4 tabular" onSubmit={e => {
        e.preventDefault();
        if (!alertOffer || !Number.isSafeInteger(Number(target)) || Number(target)<=0) return;
        addAlert({productId:product.id,variantId:variant.id,store:alertOffer.store,targetPrice:Number(target)});
        toast({tone:"success",title:"Price alert saved",description:alertOffer.store+" · "+formatINR(Number(target))});
        setAlertOffer(null);
      }}>
        <label className="block text-sm">Target price (INR)<input className={field} type="number" required min="1" step="1" value={target} onChange={e=>setTarget(e.target.value)} /></label>
        <Button variant="primary" type="submit">Save alert</Button>
      </form>
    </Modal>
  </>;
}
