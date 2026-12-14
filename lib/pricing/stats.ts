import type { DailyPricePoint } from "./history";

export interface PriceStats {
  highest: number;
  average: number;
  genuineLowest: number;
  genuineLowestDate: string | null;
  current: number;
  pctAboveLowest: number;
  inStockDays: number;
  oosDays: number;
}

/** Median of a numeric sample; 0 for an empty sample. */
export function medianPrice(values: number[]): number {
  const sorted = values.filter(value => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * Computes price statistics for a variant history series.
 * - Out-of-stock days (`inStock === false` or `price === null`) are always excluded.
 * - Detected fake-hike zone days are excluded from `genuineLowest`, while kept
 *   for `highest` and `average`.
 */
export function computePriceStats(
  series: DailyPricePoint[],
  flaggedHikeDates: Set<string> = new Set(),
  useEffectivePrice = false
): PriceStats {
  const inStockPoints = series.filter(
    (p) => p.inStock && (useEffectivePrice ? p.effectivePrice : p.price) !== null
  );
  const oosDays = series.length - inStockPoints.length;

  if (inStockPoints.length === 0) {
    return {
      highest: 0,
      average: 0,
      genuineLowest: 0,
      genuineLowestDate: null,
      current: 0,
      pctAboveLowest: 0,
      inStockDays: 0,
      oosDays,
    };
  }

  const getVal = (p: DailyPricePoint): number =>
    (useEffectivePrice ? p.effectivePrice : p.price) as number;

  let highest = -Infinity;
  let sum = 0;
  for (const pt of inStockPoints) {
    const val = getVal(pt);
    if (val > highest) highest = val;
    sum += val;
  }

  const nonHikePoints = inStockPoints.filter(
    (p) => !flaggedHikeDates.has(p.date)
  );

  let genuineLowest = nonHikePoints.length ? Infinity : 0;
  let genuineLowestDate: string | null = null;
  for (const pt of nonHikePoints) {
    const val = getVal(pt);
    if (val < genuineLowest) {
      genuineLowest = val;
      genuineLowestDate = pt.date;
    }
  }

  const current = getVal(inStockPoints[inStockPoints.length - 1]);
  const average = Math.round(sum / inStockPoints.length);
  const pctAboveLowest =
    genuineLowest > 0
      ? ((current - genuineLowest) / genuineLowest) * 100
      : 0;

  return {
    highest,
    average,
    genuineLowest,
    genuineLowestDate,
    current,
    pctAboveLowest,
    inStockDays: inStockPoints.length,
    oosDays,
  };
}
