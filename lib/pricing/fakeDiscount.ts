import type { DailyPricePoint } from "./history";

export interface HikeZone {
  zoneStart: string;
  zoneEnd: string;
  saleStart: string;
  preHikePrice: number;
  hikePeakPrice: number;
  salePrice: number;
  saleMrp: number;
  hikePct: number;
  advertisedDiscountPct: number;
  trueDiscountPct: number;
}

export interface HikeDetectionResult {
  detected: boolean;
  zones: HikeZone[];
  latestZone: HikeZone | null;
  flaggedDates: Set<string>;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function advertisedDiscount(price: number, mrp: number): number {
  if (mrp <= 0 || price >= mrp) return 0;
  return ((mrp - price) / mrp) * 100;
}

/**
 * Detects fake pre-sale price/MRP hikes across a daily price series.
 *
 * For each sale event window S where advertised discount jumps >= 25 percentage
 * points vs prior day, looks back 3-7 days. Flags if price or MRP rose >= 8%
 * above the trailing-30-day pre-hike median and the post-sale price lands within
 * +-5% of that pre-hike median.
 */
export function detectFakeHikes(
  series: DailyPricePoint[],
  visibleStartDate?: string
): HikeDetectionResult {
  const zones: HikeZone[] = [];
  const flaggedDates = new Set<string>();

  let lastSaleStart = -1;

  for (let s = 1; s < series.length; s += 1) {
    const prev = series[s - 1];
    const curr = series[s];
    if (!prev.inStock || !curr.inStock || prev.price === null || curr.price === null) {
      continue;
    }

    const prevDisc = advertisedDiscount(prev.price, prev.mrp);
    const currDisc = advertisedDiscount(curr.price, curr.mrp);
    if (currDisc - prevDisc < 25) continue;

    // Look back 3-7 days before S for inflated price/MRP
    const lookbackStart = Math.max(0, s - 7);
    const lookbackEnd = s - 1;
    if (lookbackEnd - lookbackStart + 1 < 3) continue;

    // Trailing 30-day median prior to the 7-day lookback window (or prior to hike)
    const baselineStart = Math.max(0, lookbackStart - 30);
    const baselinePts = series
      .slice(baselineStart, lookbackStart)
      .filter((p) => p.inStock && p.price !== null);
    if (baselinePts.length === 0) continue;

    const preHikeMedianPrice = median(baselinePts.map((p) => p.price as number));
    const preHikeMedianMrp = median(baselinePts.map((p) => p.mrp));
    if (preHikeMedianPrice <= 0) continue;

    // Find elevated days inside [lookbackStart .. lookbackEnd]
    const elevatedIndices: number[] = [];
    let hikePeakPrice = 0;
    let hikePeakMrp = 0;

    for (let j = Math.max(lookbackStart, lastSaleStart + 1); j <= lookbackEnd; j += 1) {
      const pt = series[j];
      if (!pt.inStock || pt.price === null) continue;
      const priceRose = (pt.price - preHikeMedianPrice) / preHikeMedianPrice >= 0.08;
      const mrpRose =
        preHikeMedianMrp > 0 &&
        (pt.mrp - preHikeMedianMrp) / preHikeMedianMrp >= 0.08;

      if (priceRose || mrpRose) {
        elevatedIndices.push(j);
        if (pt.price > hikePeakPrice) hikePeakPrice = pt.price;
        if (pt.mrp > hikePeakMrp) hikePeakMrp = pt.mrp;
      }
    }

    // Require at least 3 elevated days in the 3-7 day lookback window
    if (elevatedIndices.length < 3) continue;

    // Also include MRP bump on sale day if MRP rose during sale itself
    const postSaleDiffPct =
      Math.abs(curr.price - preHikeMedianPrice) / preHikeMedianPrice;
    if (postSaleDiffPct > 0.05) continue;

    const zoneStartIdx = elevatedIndices[0];
    const zoneEndIdx = elevatedIndices[elevatedIndices.length - 1];
    const zoneStart = series[zoneStartIdx].date;
    const zoneEnd = series[zoneEndIdx].date;

    const hikePctRaw =
      100 * Math.max(hikePeakPrice / preHikeMedianPrice - 1,
        preHikeMedianMrp > 0 ? hikePeakMrp / preHikeMedianMrp - 1 : 0);

    const trueDiscountRaw =
      preHikeMedianPrice > curr.price
        ? ((preHikeMedianPrice - curr.price) / preHikeMedianPrice) * 100
        : 0;

    for (let k = zoneStartIdx; k <= zoneEndIdx; k += 1) {
      flaggedDates.add(series[k].date);
    }

    const zone: HikeZone = {
      zoneStart,
      zoneEnd,
      saleStart: curr.date,
      preHikePrice: Math.round(preHikeMedianPrice),
      hikePeakPrice: Math.round(hikePeakPrice),
      salePrice: curr.price,
      saleMrp: curr.mrp,
      hikePct: Math.round(hikePctRaw),
      advertisedDiscountPct: Math.round(currDisc),
      trueDiscountPct: Math.round(trueDiscountRaw),
    };

    if (!visibleStartDate || zone.zoneEnd >= visibleStartDate) {
      zones.push(zone);
    }

    // A later sale needs fresh pre-sale evidence. The selling price can
    // stay flat between two events driven entirely by MRP changes.
    lastSaleStart = s;
  }

  return {
    detected: zones.length > 0,
    zones,
    latestZone: zones.length > 0 ? zones[zones.length - 1] : null,
    flaggedDates,
  };
}

/** Minimum priced days of history before hike detection is meaningful. */
export const MIN_HISTORY_DAYS = 7;

export function emptyHikes(): HikeDetectionResult {
  return { detected: false, zones: [], latestZone: null, flaggedDates: new Set() };
}

export interface HistoryGate {
  /** False when there is not enough history yet: show "Needs 7+ days of data". */
  ready: boolean;
  /** Priced days present in the series. */
  days: number;
  hikes: HikeDetectionResult;
}

/**
 * Live histories start with one or two points, where a hike verdict would be
 * noise. Detection runs only once at least `MIN_HISTORY_DAYS` priced days exist,
 * and only over points that carry an MRP (an advertised discount needs one).
 */
export function detectHikesWithGate(series: DailyPricePoint[], visibleStartDate?: string): HistoryGate {
  const days = series.filter(point => point.inStock && point.price !== null).length;
  if (days < MIN_HISTORY_DAYS) return { ready: false, days, hikes: emptyHikes() };
  const withMrp = series.map(point => point.mrp > 0 ? point : { ...point, inStock: false });
  return { ready: true, days, hikes: detectFakeHikes(withMrp, visibleStartDate) };
}
