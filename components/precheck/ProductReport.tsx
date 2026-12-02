import { useMemo, useState } from "react";
import { Headphones, Package, Smartphone } from "lucide-react";
import { Badge, VerdictBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { computeReviewCredibility, computePurchaseVerdict } from "@/lib/credibility";
import { formatINR, formatPercent } from "@/lib/format";
import { formatAxisDate } from "@/lib/dates";
import { buildVariantDailySeries, computePriceStats, detectFakeHikes } from "@/lib/pricing";
import { useCartIQStore } from "@/lib/store";
import type { Product, Variant } from "@/lib/types";
import { PriceHistory } from "./PriceHistory";
import { StoreComparison } from "./StoreComparison";

export function ProductReport({ product, variant, onVariant }: {
  product: Product; variant: Variant; onVariant: (id: string) => void;
}) {
  const [includeOffers, setIncludeOffers] = useState(false);
  const history = useCartIQStore(s => s.priceHistory[product.id][variant.id]);
  const productOffers = useCartIQStore(s => s.storeOffers[product.id]);
  const reviews = useCartIQStore(s => s.reviews[product.id]);
  const offers = useMemo(() => productOffers.filter(o => o.variantId === variant.id), [productOffers, variant.id]);
  const series = useMemo(() => buildVariantDailySeries(history, offers), [history, offers]);
  const hikes = useMemo(() => detectFakeHikes(series), [series]);
  const credibility = useMemo(() => computeReviewCredibility(reviews), [reviews]);
  const stats = computePriceStats(series, hikes.flaggedDates);
  const best = offers.filter(o => o.inStock).sort((a,b) => a.price - b.price)[0];
  if (best && stats.genuineLowestDate) {
    stats.current = best.price;
    stats.pctAboveLowest = (best.price - stats.genuineLowest) / stats.genuineLowest * 100;
  }
  const verdict = computePurchaseVerdict({ credibility, priceStats: stats, hikeDetection: hikes });
  const zone = hikes.latestZone;
  const Icon = product.image === "smartphone" ? Smartphone : /headphone|earbud/.test(product.image) ? Headphones : Package;

  return <>
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid size-16 place-items-center rounded-xl border border-cq-border bg-cq-bg"><Icon size={32} aria-hidden /></div>
        <div className="min-w-0 flex-1"><p className="text-xs text-cq-muted">{product.brand}</p><h2 className="text-xl font-semibold">{product.title}</h2></div>
        {best && <div><p className="text-xs text-cq-muted">Best price · {best.store}</p><strong className="text-2xl">{formatINR(best.price)}</strong>
          <p className="text-sm text-cq-muted"><del>{formatINR(best.mrp)}</del> · {formatPercent((1-best.price/best.mrp)*100)} off</p></div>}
      </div>
      <div className="flex flex-wrap gap-2">{product.variants.map(v => <Pill key={v.id} active={variant.id === v.id} onClick={() => onVariant(v.id)}>{v.label}</Pill>)}</div>
      <div className="flex flex-wrap items-center gap-3 border-t border-cq-border pt-4"><VerdictBadge verdict={verdict.verdict} /><p className="text-sm">{verdict.summary}</p></div>
    </Card>
    <PriceHistory series={series} hikes={hikes} includeOffers={includeOffers} onOffersChange={setIncludeOffers} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card tone={zone ? "red" : "green"}>
        <h3 className="font-semibold">{zone ? "Pre-sale hike detected" : "No manipulation detected"}</h3>
        {zone ? <>
          <p className="my-3 text-sm">Prices or MRP rose {zone.hikePct}% during {formatAxisDate(zone.zoneStart)}–{formatAxisDate(zone.zoneEnd)}. The sale price of {formatINR(zone.salePrice)} was close to the earlier median of {formatINR(zone.preHikePrice)}.</p>
          <div className="flex gap-8">{[["Advertised discount",zone.advertisedDiscountPct],["True discount",zone.trueDiscountPct]].map(([label,value]) => <div key={label}><p className="text-xs text-cq-muted">{label}</p><strong className="text-xl">{value}%</strong></div>)}</div>
        </> : <p className="mt-2 text-sm">The 180-day history shows no qualifying pre-sale hike.</p>}
      </Card>
      <Card>
        <div className="flex justify-between"><h3 className="font-semibold">Review credibility</h3><strong>{credibility.score}/100</strong></div>
        <div role="meter" aria-label="Review credibility" aria-valuemin={0} aria-valuemax={100} aria-valuenow={credibility.score} className="relative my-4 h-2 rounded-full bg-gradient-to-r from-cq-red via-cq-amber to-cq-green">
          <span style={{left: credibility.score+"%"}} className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-cq-text ring-2 ring-cq-bg" /></div>
        <p className="text-xs text-cq-muted">{reviews.length} reviews · {100-credibility.metrics.unverifiedPct}% verified purchases</p>
        <div className="mt-2 flex flex-wrap gap-2">{credibility.flags.map(flag => <Badge key={flag} tone="amber" className="max-w-full whitespace-normal">{flag}</Badge>)}</div>
      </Card>
    </div>
    <StoreComparison includeOffers={includeOffers} offers={offers} product={product} variant={variant} />
  </>;
}
