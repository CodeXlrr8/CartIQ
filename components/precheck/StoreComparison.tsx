import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { TargetAlert } from "./TargetAlert";
import { SourceLabel } from "./SourceLabel";
import { formatINR } from "@/lib/format";
import { computeNetEffectivePrice } from "@/lib/pricing";
import type { Product, StoreOffer, Variant } from "@/lib/types";

/** Live rows can share a mapped store (AJIO and JioMart both map to "Other"), so the seller names key rows. */
const keyOf = (offer: StoreOffer) => offer.seller ?? offer.store;

export function StoreComparison({ offers, product, variant, includeOffers, source, fetchedAt }: {
  includeOffers: boolean; offers: StoreOffer[]; product: Product; variant: Variant;
  source?: "live" | "demo"; fetchedAt?: string | number;
}) {
  const [store, setStore] = useState<string | undefined>(() => {
    const initial = offers.filter(o => o.inStock).sort((a,b) => computeNetEffectivePrice(a).netEffective - computeNetEffectivePrice(b).netEffective)[0];
    return initial ? keyOf(initial) : undefined;
  });
  const [overrides, setOverrides] = useState<Record<string,string>>({});
  const [alertOffer, setAlertOffer] = useState<StoreOffer | null>(null);
  const [alertPrice, setAlertPrice] = useState(0);
  const rows = offers.map(offer => {
    const index = includeOffers ? overrides[keyOf(offer)] ?? "auto" : "-1";
    return { offer, breakdown: computeNetEffectivePrice(offer, index === "auto" ? undefined : Number(index)) };
  }).sort((a,b) => Number(b.offer.inStock)-Number(a.offer.inStock) || a.breakdown.netEffective-b.breakdown.netEffective);
  const selected = rows.find(row => keyOf(row.offer) === store) ?? rows[0];
  if (!selected) return <Card>
    {source && fetchedAt !== undefined && <SourceLabel source={source} fetchedAt={fetchedAt} />}
    <h3 className={source ? "mt-3 font-semibold" : "font-semibold"}>Compare stores</h3>
    <div className="flex flex-col items-center gap-2 text-center">
      <EmptyIllustration/>
      <p className="text-sm text-cq-muted">No store offers for this variant yet.</p>
      <Button size="sm" onClick={()=>document.getElementById("product-search")?.focus()}>Search another product</Button>
    </div>
  </Card>;
  const { offer, breakdown } = selected;
  const field = "mt-1 block w-full rounded-lg border border-cq-border bg-cq-bg px-3 py-2 text-sm";
  const stock = (o: StoreOffer) => o.inStock === null ? "Unknown" : o.inStock ? "In stock" : "Out of stock";
  return <>
    <Card variant="secondary" padding="sm">
      {source && fetchedAt !== undefined && <SourceLabel source={source} fetchedAt={fetchedAt} />}
      <details className={source ? "mt-3" : undefined}><summary className="cursor-pointer font-semibold">Net effective price · {formatINR(breakdown.netEffective)}</summary>
        <div className="my-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-cq-muted">Store<select className={field} value={keyOf(offer)} onChange={e => setStore(e.target.value)}>{offers.map(o => <option key={keyOf(o)} value={keyOf(o)}>{keyOf(o)}</option>)}</select></label>
          <label className="text-xs text-cq-muted">Bank or UPI offer<select className={field} disabled={!includeOffers} value={includeOffers ? overrides[keyOf(offer)] ?? "auto" : "-1"} onChange={e => setOverrides({...overrides,[keyOf(offer)]:e.target.value})}>
            <option value="auto">Auto-pick best offer</option><option value="-1">No offer</option>
            {offer.bankOffers.map((bank,i) => <option key={bank.label} value={i}>{bank.label}</option>)}</select></label>
        </div>
        <dl className="space-y-2 text-sm">{Object.entries({"Base price":offer.price,"Delivery fee":offer.deliveryFee,"Platform fee":offer.platformFee,"Bank discount":-breakdown.bankDiscount,"Net effective price":breakdown.netEffective}).map(([label,value]) =>
          <div key={label} className="flex justify-between gap-2"><dt>{label}</dt><dd>{formatINR(value)}</dd></div>)}</dl>
      </details>
    </Card>
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold tracking-tight text-cq-text">Compare stores</h3>
        {source && fetchedAt !== undefined && <SourceLabel source={source} fetchedAt={fetchedAt} />}
      </div>
      <div className="mt-4">
      <table className="block w-full text-left text-sm xl:table"><thead className="hidden text-xs text-cq-muted xl:table-header-group"><tr>{["Store","Base price","Effective price","Seller rating","Stock","Alert"].map(s => <th className="p-2" key={s}>{s}</th>)}</tr></thead>
        <tbody className="grid gap-3 sm:grid-cols-2 xl:table-row-group">{rows.map(({offer:o,breakdown:b}) => {
          const best = o.inStock && b.netEffective === rows[0].breakdown.netEffective;
          return <tr key={keyOf(o)} className={"block rounded-xl border p-3 xl:table-row xl:border-x-0 " + (best ? "border-cq-green/50 bg-cq-green/10" : "border-cq-border")}>
            <th scope="row" className="block py-2 xl:table-cell xl:p-2">{keyOf(o)}{best && <small className="block text-cq-green">Best deal</small>}</th>
            {Object.entries({"Base price":formatINR(o.price),"Effective price":formatINR(b.netEffective),"Seller rating":o.sellerRating == null ? "—" : o.sellerRating.toFixed(1)+"/5","Stock":stock(o)}).map(([label,value]) => <td key={label} className="flex justify-between gap-1 py-1 xl:table-cell xl:p-2"><span className="text-cq-muted xl:hidden">{label}</span>{value}</td>)}
            <td className="block pt-3 xl:table-cell xl:p-2"><Button size="sm" onClick={() => { setAlertPrice(b.netEffective); setAlertOffer(o); }}>Set Target Price Alert</Button></td>
          </tr>;
        })}</tbody>
      </table>
      </div>
    </Card>
    {alertOffer && <TargetAlert productId={product.id} title={product.title+" · "+variant.label} offer={alertOffer} price={alertPrice} onClose={()=>setAlertOffer(null)}/>}
  </>;
}
