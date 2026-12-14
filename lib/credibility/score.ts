import type { Review } from "@/lib/types";

/**
 * Minimum sampled reviews before a 0-100 credibility score means anything.
 * Below this the UI shows a "Review summary (sampled)" card instead.
 */
export const MIN_REVIEWS_FOR_CREDIBILITY = 20;

export function canScoreCredibility(sampleSize: number): boolean {
  return sampleSize >= MIN_REVIEWS_FOR_CREDIBILITY;
}

export interface CredibilityBreakdown {
  burstPenalty: number;
  unverifiedPenalty: number;
  repetitionPenalty: number;
  skewPenalty: number;
}

export interface CredibilityMetrics {
  totalReviews: number;
  maxIn48h: number;
  burstSharePct: number;
  unverifiedPct: number;
  nearDuplicateCount: number;
  fiveStarPct: number;
  oneStarPct: number;
}

export interface CredibilityResult {
  score: number;
  tier: "high" | "moderate" | "low";
  flags: string[];
  breakdown: CredibilityBreakdown;
  metrics: CredibilityMetrics;
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function buildWordNgrams(text: string, n = 3): Set<string> {
  const words = tokenizeWords(text);
  const grams = new Set<string>();
  if (words.length < n) {
    if (words.length >= 2) {
      for (let i = 0; i <= words.length - 2; i += 1) {
        grams.add(`${words[i]} ${words[i + 1]}`);
      }
    } else if (words.length === 1) {
      grams.add(words[0]);
    }
    return grams;
  }
  for (let i = 0; i <= words.length - n; i += 1) {
    grams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return grams;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const token of smaller) {
    if (larger.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Computes Review Credibility Score (0-100) starting at 100 and subtracting:
 * - Burst penalty (max 35): max share of reviews in any rolling 48h window vs baseline
 * - Unverified-purchase penalty (max 30): proportional above 15%
 * - Repetition penalty (max 25): pairwise Jaccard similarity on word 3-grams
 * - Rating-distribution skew penalty (max 10): extreme J-shaped distribution
 */
export function computeReviewCredibility(reviews: Review[]): CredibilityResult {
  const total = reviews.length;
  if (total === 0) {
    return {
      score: 50,
      tier: "moderate",
      flags: ["No reviews available yet"],
      breakdown: {
        burstPenalty: 0,
        unverifiedPenalty: 0,
        repetitionPenalty: 0,
        skewPenalty: 0,
      },
      metrics: {
        totalReviews: 0,
        maxIn48h: 0,
        burstSharePct: 0,
        unverifiedPct: 0,
        nearDuplicateCount: 0,
        fiveStarPct: 0,
        oneStarPct: 0,
      },
    };
  }

  const flags: string[] = [];

  // 1. Burst penalty (max 35)
  const timestamps = reviews
    .map((r) => new Date(r.date).getTime())
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => a - b);

  let maxIn48h = 1;
  if (timestamps.length > 0) {
    const windowMs = 48 * 3600 * 1000;
    let right = 0;
    for (let left = 0; left < timestamps.length; left += 1) {
      while (
        right < timestamps.length &&
        timestamps[right] - timestamps[left] <= windowMs
      ) {
        right += 1;
      }
      maxIn48h = Math.max(maxIn48h, right - left);
    }
  }

  const spanHours =
    timestamps.length >= 2
      ? Math.max(48, (timestamps[timestamps.length - 1] - timestamps[0]) / 3600000)
      : 48;
  const baselineShare = Math.min(0.12, 48 / spanHours);
  const burstShare = maxIn48h / total;
  const burstThreshold = Math.max(0.15, baselineShare * 2);

  let burstPenalty = 0;
  if (burstShare > burstThreshold && maxIn48h >= 8) {
    burstPenalty = Math.min(
      35,
      Math.round(((burstShare - burstThreshold) / (0.45 - burstThreshold)) * 35)
    );
  }
  const burstSharePct = Math.round(burstShare * 100);
  if (burstPenalty >= 10) {
    flags.push(`Review burst: ${maxIn48h} reviews in 48h (${burstSharePct}% of total)`);
  }

  // 2. Unverified-purchase penalty (max 30, proportional above 15%)
  const unverifiedCount = reviews.filter((r) => !r.verifiedPurchase).length;
  const unverifiedShare = unverifiedCount / total;
  const unverifiedPenalty =
    unverifiedShare > 0.15
      ? Math.min(30, Math.round(((unverifiedShare - 0.15) / 0.35) * 30))
      : 0;
  const unverifiedPct = Math.round(unverifiedShare * 100);
  if (unverifiedPenalty >= 8) {
    flags.push(`${unverifiedPct}% unverified purchases`);
  }

  // 3. Repetition penalty (max 25, pairwise Jaccard >= 0.45 on word 3-grams)
  const gramSets = reviews.map((r) => buildWordNgrams(r.text, 3));
  let similarPairs = 0;
  const duplicateIndices = new Set<number>();

  for (let i = 0; i < gramSets.length; i += 1) {
    for (let j = i + 1; j < gramSets.length; j += 1) {
      if (jaccardSimilarity(gramSets[i], gramSets[j]) >= 0.45) {
        similarPairs += 1;
        duplicateIndices.add(i);
        duplicateIndices.add(j);
      }
    }
  }

  const nearDuplicateCount = duplicateIndices.size;
  // Pair density distinguishes a shared campaign from isolated matching reviews.
  const dupShare = total > 1 ? similarPairs / (total * (total - 1) / 2) : 0;
  const repetitionPenalty =
    dupShare > 0.05
      ? Math.min(25, Math.round(((dupShare - 0.05) / 0.25) * 25))
      : 0;
  if (repetitionPenalty >= 8) {
    flags.push(`Repetitive phrasing (${nearDuplicateCount} near-duplicates)`);
  }

  // 4. Rating-distribution skew penalty (max 10, extreme J-shaped distribution)
  const fiveCount = reviews.filter((r) => r.rating === 5).length;
  const oneCount = reviews.filter((r) => r.rating === 1).length;
  const fiveShare = fiveCount / total;
  const oneShare = oneCount / total;
  const midShare = 1 - (fiveShare + oneShare);

  let skewPenalty = 0;
  if (fiveShare + oneShare >= 0.85 && oneShare >= 0.1 && midShare <= 0.15) {
    skewPenalty = 10;
    flags.push("Extreme J-shaped rating distribution");
  } else if (fiveShare >= 0.9) {
    skewPenalty = 8;
    flags.push("Unusually skewed 5-star concentration");
  }

  const totalPenalty =
    burstPenalty + unverifiedPenalty + repetitionPenalty + skewPenalty;
  const score = Math.max(0, Math.min(100, 100 - totalPenalty));
  const tier: CredibilityResult["tier"] =
    score >= 66 ? "high" : score >= 45 ? "moderate" : "low";

  return {
    score,
    tier,
    flags,
    breakdown: {
      burstPenalty,
      unverifiedPenalty,
      repetitionPenalty,
      skewPenalty,
    },
    metrics: {
      totalReviews: total,
      maxIn48h,
      burstSharePct,
      unverifiedPct,
      nearDuplicateCount,
      fiveStarPct: Math.round(fiveShare * 100),
      oneStarPct: Math.round(oneShare * 100),
    },
  };
}
