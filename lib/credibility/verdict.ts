import { formatINR } from "@/lib/format";
import type { HikeDetectionResult } from "@/lib/pricing/fakeDiscount";
import type { PriceStats } from "@/lib/pricing/stats";
import type { CredibilityResult } from "./score";

export type PurchaseVerdict = "Buy Now" | "Wait" | "Avoid";

export interface VerdictResult {
  verdict: PurchaseVerdict;
  summary: string;
  reasons: string[];
}

export interface VerdictInput {
  credibility: CredibilityResult;
  priceStats: PriceStats;
  hikeDetection: HikeDetectionResult;
}

/**
 * Verdict rule:
 * - `Avoid` if credibility < 45 OR (price > 15% above genuine low AND hike detected)
 * - `Wait` if hike detected OR price > 8% above genuine low OR credibility 45..65
 * - Else `Buy Now`
 */
export function computePurchaseVerdict({
  credibility,
  priceStats,
  hikeDetection,
}: VerdictInput): VerdictResult {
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
  };
}
