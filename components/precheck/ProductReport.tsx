import { useMemo, useState } from "react";
import { Headphones, Package, Smartphone } from "lucide-react";
import { Badge, VerdictBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import {
  MIN_REVIEWS_FOR_CREDIBILITY,
  canScoreCredibility,
  computeReviewCredibility,
  computePurchaseVerdict,
} from "@/lib/credibility";
import { formatINR, formatPercent } from "@/lib/format";
import { formatAxisDate } from "@/lib/dates";
import {
  buildVariantDailySeries,
  computePriceStats,
  detectFakeHikes,
  detectHikesWithGate,
  emptyHikes,
  liveSeries,
  medianPrice,
} from "@/lib/pricing";
import { useCartIQStore } from "@/lib/store";
import type { Product, Variant } from "@/lib/types";
import type { LiveDetails } from "@/lib/providers/types";
import { PriceHistory } from "./PriceHistory";
import { StoreComparison } from "./StoreComparison";
import { SourceLabel } from "./SourceLabel";

export interface LiveReportProps {
  details: LiveDetails;
  fetchedAt: string;
  /** Set while a variant pill's product page is loading. */
  switching?: boolean;
}

export function ProductReport({ product, variant, onVariant, live }: {
  product: Product; variant: Variant; onVariant: (id: string) => void; live?: LiveReportProps;
}) {
  const [includeOffers, setIncludeOffers] = useState(false);
  const updated = useCartIQStore(s => s.catalogUpdatedAt);
  const storedHistory = useCartIQStore(s => s.priceHistory[product.id]?.[variant.id]);
  const storedOffers = useCartIQStore(s => s.storeOffers[product.id]);
  const storedReviews = useCartIQStore(s => s.reviews[product.id]);
  const source = live ? "live" : "demo";
  const fetchedAt = live ? live.fetchedAt : updated;

  // Live inputs: Google price-insights rows for this variant plus saved snapshots.
  const liveRows = useMemo(() => {
    if (!live) return [];
    const key = live.details.variantKey;
    return live.details.history.filter(row => row.variant_key === key);
  }, [live]);
  const demoOffers = useMemo(
    () => (storedOffers ?? []).filter(o => o.variantId === variant.id),
    [storedOffers, variant.id]
  );
  const offers = live ? live.details.offers : demoOffers;
  const reviews = useMemo(
    () => live ? live.details.reviews : (storedReviews ?? []),
    [live, storedReviews]
  );
  const series = useMemo(
    () => live ? liveSeries(liveRows).series : buildVariantDailySeries(storedHistory ?? {}, demoOffers),
    [live, liveRows, storedHistory, demoOffers]
  );
  const hikeGate = useMemo(() => live ? detectHikesWithGate(series) : null, [live, series]);
  const hikes = hikeGate ? (hikeGate.ready ? hikeGate.hikes : emptyHikes()) : detectFakeHikes(series);
  const credibility = useMemo(() => computeReviewCredibility(reviews), [reviews]);
  const scoreable = live ? canScoreCredibility(reviews.length) : true;
  const stats = computePriceStats(series, hikes.flaggedDates);
  const best = offers.filter(o => o.inStock !== false).sort((a, b) => a.price - b.price)[0];
  if (best && (stats.genuineLowestDate || live)) {
    stats.current = best.price;
    if (stats.genuineLowest > 0) stats.pctAboveLowest = (best.price - stats.genuineLowest) / stats.genuineLowest * 100;
  }
  // Live data stays "limited" until there is a week of history and a scoreable review sample.
  const limited = !!live && (!hikeGate?.ready || !scoreable);
  const verdict = computePurchaseVerdict({
    credibility, priceStats: stats, hikeDetection: hikes,
    ...(limited ? {
      confidence: "limited" as const,
      crossStoreMedian: medianPrice(offers.map(o => o.price)),
      typicalRange: live?.details.typicalRange ?? null,
    } : {}),
  });
  const zone = hikes.latestZone;
  const collecting = !!live && !!hikeGate && !hikeGate.ready;
  const imageUrl = live && /^https?:\/\//.test(product.image) ? product.image : null;
  const Icon = product.image === "smartphone" ? Smartphone : /headphone|earbud/.test(product.image) ? Headphones : Package;
  const sourceLabel = <SourceLabel source={source} fetchedAt={fetchedAt} />;

  return <>
    <Card className="space-y-4">
      {sourceLabel}
      <div className="flex flex-wrap items-center gap-4">
        {imageUrl ? (
          // Live thumbnails are absolute URLs; demo images are local icon keys.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" width={64} height={64} loading="lazy" referrerPolicy="no-referrer"
            className="size-16 rounded-xl border border-cq-border bg-cq-bg object-cover" />
        ) : <div className="grid size-16 place-items-center rounded-xl border border-cq-border bg-cq-bg"><Icon size={32} aria-hidden /></div>}
        <div className="min-w-0 flex-1 basis-40"><p className="text-xs text-cq-muted">{product.brand}</p><h2 className="text-lg font-semibold tracking-tight text-cq-text">{product.title}</h2></div>
        {best && <div><p className="text-xs text-cq-muted">Best price · {best.seller ?? best.store}</p><strong className="text-2xl">{formatINR(best.price)}</strong>
          {best.mrp != null && <p className="text-sm text-cq-muted"><del>{formatINR(best.mrp)}</del> · {formatPercent((1-best.price/best.mrp)*100)} off</p>}</div>}
      </div>
      <div className="flex flex-wrap gap-2">{product.variants.map(v => <Pill key={v.id} active={variant.id === v.id} disabled={live?.switching} onClick={() => onVariant(v.id)}>{v.label}</Pill>)}</div>
      {live?.switching && <p role="status" className="text-xs text-cq-muted">Loading variant…</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-cq-border pt-4"><VerdictBadge verdict={verdict.verdict} />
        {verdict.confidence === "limited" && <Badge tone="amber">Limited data</Badge>}
        <p className="text-sm">{verdict.summary}</p></div>
    </Card>
    <PriceHistory live={!!live} series={series} hikes={hikes} includeOffers={includeOffers} onOffersChange={setIncludeOffers}
      source={source} fetchedAt={fetchedAt}
      note={collecting ? `Collecting history: ${hikeGate!.days} ${hikeGate!.days === 1 ? "day" : "days"}` : undefined} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card delay={0.08} tone={collecting ? "default" : zone ? "red" : "green"}>
        {sourceLabel}
        {collecting ? <>
          <h3 className="mt-3 font-semibold">Price manipulation</h3>
          <p className="mt-2 text-sm">Needs 7+ days of data to detect pre-sale hikes. Collecting history: {hikeGate!.days} {hikeGate!.days === 1 ? "day" : "days"} so far.</p>
        </> : zone ? <>
          <h3 className="mt-3 font-semibold">Pre-sale hike detected</h3>
          <p className="my-3 text-sm">Prices or MRP rose {zone.hikePct}% during {formatAxisDate(zone.zoneStart)}–{formatAxisDate(zone.zoneEnd)}. The sale price of {formatINR(zone.salePrice)} was close to the earlier median of {formatINR(zone.preHikePrice)}.</p>
          <div className="flex gap-8">{[["Advertised discount",zone.advertisedDiscountPct],["True discount",zone.trueDiscountPct]].map(([label,value]) => <div key={label}><p className="text-xs text-cq-muted">{label}</p><strong className="text-xl">{value}%</strong></div>)}</div>
        </> : <>
          <h3 className="mt-3 font-semibold">No manipulation detected</h3>
          <p className="mt-2 text-sm">{live ? "The collected history shows no qualifying pre-sale hike." : "The 180-day history shows no qualifying pre-sale hike."}</p>
        </>}
      </Card>
      {scoreable ? <Card delay={0.12}>
        {sourceLabel}
        <div className="mt-3 flex justify-between"><h3 className="font-semibold">Review credibility</h3><strong>{credibility.score}/100</strong></div>
        <div role="meter" aria-label="Review credibility" aria-valuemin={0} aria-valuemax={100} aria-valuenow={credibility.score} className="relative my-4 h-2 rounded-full bg-gradient-to-r from-cq-muted via-cq-amber to-cq-green">
          <span style={{left: credibility.score+"%"}} className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-cq-text ring-2 ring-cq-bg" /></div>
        <p className="text-xs text-cq-muted">{reviews.length} reviews · {100-credibility.metrics.unverifiedPct}% verified purchases</p>
        <div className="mt-2 flex flex-wrap gap-2">{credibility.flags.map(flag => <Badge key={flag} tone="amber" className="max-w-full whitespace-normal">{flag}</Badge>)}</div>
      </Card> : <Card delay={0.12}>
        {sourceLabel}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Review summary (sampled)</h3><Badge tone="amber">Limited data</Badge></div>
        <dl className="my-3 grid grid-cols-3 gap-2">
          {[["Rating", live!.details.rating == null ? "—" : live!.details.rating+"/5"],
            ["Reviews", live!.details.reviewCount ? live!.details.reviewCount.toLocaleString("en-IN") : "—"],
            ["Sampled", String(reviews.length)]].map(([label,value]) =>
            <div key={label}><dt className="text-xs text-cq-muted">{label}</dt><dd className="text-lg font-bold">{value}</dd></div>)}
        </dl>
        <p className="text-xs text-cq-muted">Credibility scoring needs {MIN_REVIEWS_FOR_CREDIBILITY}+ reviews — this sample is too small to score. Reviews are a Google sample, not the full listing history.</p>
      </Card>}
    </div>
    <StoreComparison includeOffers={includeOffers} offers={offers} product={product} variant={variant} source={source} fetchedAt={fetchedAt} />
  </>;
}
