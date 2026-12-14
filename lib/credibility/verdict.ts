import { formatINR } from "@/lib/format";
import type { HikeDetectionResult } from "@/lib/pricing/fakeDiscount";
import type { PriceStats } from "@/lib/pricing/stats";
import type { CredibilityResult } from "./score";

export type PurchaseVerdict = "Buy Now" | "Wait" | "Avoid";

/** `limited` = live product whose history or review sample is still too thin to score. */
export type VerdictConfidence = "full" | "limited";

export interface VerdictResult {
  verdict: PurchaseVerdict;
  summary: string;
  reasons: string[];
  confidence: VerdictConfidence;
}

export interface VerdictInput {
  credibility: CredibilityResult;
  priceStats: PriceStats;
  hikeDetection: HikeDetectionResult;
  confidence?: VerdictConfidence;
  /** Median of the currently visible store offers, used by the limited path. */
  crossStoreMedian?: number | null;
  /** Typical price range when the provider reports or history derives one. */
  typicalRange?: { low: number; high: number } | null;
}

/**
 * Verdict rule:
 * - `Avoid` if credibility < 45 OR (price > 15% above genuine low AND hike detected)
 * - `Wait` if hike detected OR price > 8% above genuine low OR credibility 45..65
 * - Else `Buy Now`
 *
 * With `confidence: "limited"` the review score and the sparse history are not
 * trusted; the verdict falls back to price vs the cross-store median and, when
 * available, price vs the typical range.
 */
export function computePurchaseVerdict({
  credibility,
  priceStats,
  hikeDetection,
  confidence = "full",
  crossStoreMedian,
  typicalRange,
}: VerdictInput): VerdictResult {
  if (confidence === "limited")
    return limitedVerdict({ priceStats, hikeDetection, crossStoreMedian, typicalRange });

  const reasons: string[] = [];
  const pctAbove = priceStats.pctAboveLowest;
  const hasHike = hikeDetection.detected;
  const credScore = credibility.score;

  if (credScore < 45) {
    reasons.push(
      `Low review credibility (${credScore}/100) with suspicious activity.`
    );
    if (credibility.flags.length > 0) {
      reasons.push(...credibility.flags.slice(0, 2));
    }
  }

  if (hasHike && hikeDetection.latestZone) {
    const z = hikeDetection.latestZone;
    reasons.push(
      `Pre-sale price hike (+${z.hikePct}%) detected before sale; true discount vs pre-hike price is ${z.trueDiscountPct}%.`
    );
  }

  if (pctAbove > 8) {
    reasons.push(
      `Current price is ${pctAbove.toFixed(1)}% above the genuine 180-day low (${formatINR(priceStats.genuineLowest)}).`
    );
  }

  if (credScore < 45 || (pctAbove > 15 && hasHike)) {
    return {
      verdict: "Avoid",
      summary:
        credScore < 45
          ? `Review authenticity is compromised (${credScore}/100) — avoid buying right now.`
          : `Inflated price (${pctAbove.toFixed(1)}% above genuine low) combined with fake-hike pricing.`,
      reasons,
      confidence,
    };
  }

  if (hasHike || pctAbove > 8 || (credScore >= 45 && credScore <= 65)) {
    if (credScore >= 45 && credScore <= 65) {
      reasons.push(
        `Moderate review credibility (${credScore}/100) — verify recent buyer feedback.`
      );
    }
    return {
      verdict: "Wait",
      summary: hasHike
        ? "Fake pre-sale price hike detected — hold for a genuine drop."
        : reasons[0],
      reasons,
      confidence,
    };
  }

  const buyReasons: string[] = [
    pctAbove <= 2
      ? `Price is within ${Math.max(0, pctAbove).toFixed(1)}% of the genuine 180-day low (${formatINR(priceStats.genuineLowest)}).`
      : `Priced cleanly at ${pctAbove.toFixed(1)}% above the genuine 180-day low (${formatINR(priceStats.genuineLowest)}).`,
    "No pre-sale price hike manipulation detected.",
    `Reviews look credible (${credScore}/100, ${100 - credibility.metrics.unverifiedPct}% verified purchases).`,
  ];

  return {
    verdict: "Buy Now",
    summary:
      pctAbove <= 2
        ? "Price is within 2% of the genuine 180-day low and reviews look credible."
        : "Fair market price with clean history and credible reviews.",
    reasons: buyReasons,
    confidence,
  };
}

/** Evidence-limited verdict for live products: market comparison only. */
function limitedVerdict({
  priceStats,
  hikeDetection,
  crossStoreMedian,
  typicalRange,
}: Pick<VerdictInput, "priceStats" | "hikeDetection" | "crossStoreMedian" | "typicalRange">): VerdictResult {
  const reasons: string[] = ["Limited data: history and review samples are still being collected."];
  const current = priceStats.current;
  let verdict: PurchaseVerdict = "Buy Now";
  let summary = "Live price looks fair against the offers visible right now.";

  if (crossStoreMedian && crossStoreMedian > 0 && current > 0) {
    const pct = ((current - crossStoreMedian) / crossStoreMedian) * 100;
    reasons.push(pct >= 0
      ? `Current price is ${pct.toFixed(1)}% above the cross-store median (${formatINR(crossStoreMedian)}).`
      : `Current price is ${Math.abs(pct).toFixed(1)}% below the cross-store median (${formatINR(crossStoreMedian)}).`);
    if (pct > 20) {
      verdict = "Avoid";
      summary = `Priced ${pct.toFixed(1)}% above the cross-store median — other stores are cheaper.`;
    } else if (pct > 8) {
      verdict = "Wait";
      summary = `Priced ${pct.toFixed(1)}% above the cross-store median — wait for the market to catch up.`;
    } else if (pct < 0) {
      summary = `Cheaper than the cross-store median by ${Math.abs(pct).toFixed(1)}%.`;
    }
  }

  if (typicalRange && current > 0) {
    reasons.push(`Typical range from price history: ${formatINR(typicalRange.low)}–${formatINR(typicalRange.high)}.`);
    if (current > typicalRange.high) {
      if (verdict === "Buy Now") { verdict = "Wait"; summary = `Above the typical range (up to ${formatINR(typicalRange.high)}) — hold for a drop.`; }
    } else if (current <= typicalRange.low && verdict === "Buy Now") {
      summary = `At or below the typical range (${formatINR(typicalRange.low)}–${formatINR(typicalRange.high)}).`;
    }
  }

  if (hikeDetection.detected && hikeDetection.latestZone) {
    const zone = hikeDetection.latestZone;
    reasons.push(`Pre-sale price hike (+${zone.hikePct}%) detected before this sale.`);
    if (verdict === "Buy Now") { verdict = "Wait"; summary = "A pre-sale price hike was detected — hold for a genuine drop."; }
  }

  return { verdict, summary, reasons, confidence: "limited" };
}
