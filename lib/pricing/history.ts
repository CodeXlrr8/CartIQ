import type {
  BankOffer,
  PricePoint,
  Store,
  StoreOffer,
} from "@/lib/types";

export interface DailyPricePoint {
  date: string;
  price: number | null;
  effectivePrice: number | null;
  mrp: number;
  inStock: boolean;
  bestStore: Store | null;
}

export interface OosSpan {
  startDate: string;
  endDate: string;
  days: number;
}

function calcDiscount(price: number, offer: BankOffer): number {
  if (offer.type === "flat") {
    return Math.min(price, Math.max(0, offer.value));
  }
  const raw = (offer.value / 100) * price;
  const capped = offer.cap !== undefined ? Math.min(raw, offer.cap) : raw;
  return Math.round(Math.min(price, Math.max(0, capped)));
}

function bestEffectiveForStore(
  basePrice: number,
  storeOffer?: StoreOffer
): number {
  if (!storeOffer) return basePrice;
  const bestBank = storeOffer.bankOffers.reduce(
    (best, offer) => Math.max(best, calcDiscount(basePrice, offer)),
    0
  );
  return Math.max(
    0,
    basePrice + storeOffer.deliveryFee + storeOffer.platformFee - bestBank
  );
}

/**
 * Aggregates a single variant's per-store 180-day price histories into one
 * daily lowest-in-stock series. Days where all stores are out of stock produce
 * `price: null` and `inStock: false` so charts render a gap instead of dipping
 * to zero or leaking stale cached prices.
 */
export function buildVariantDailySeries(
  storeHistories: Partial<Record<Store, PricePoint[]>>,
  variantStoreOffers: StoreOffer[] = []
): DailyPricePoint[] {
  const storeEntries = Object.entries(storeHistories) as Array<
    [Store, PricePoint[]]
  >;
  if (storeEntries.length === 0) return [];

  const offerByStore = new Map<Store, StoreOffer>();
  for (const offer of variantStoreOffers) {
    offerByStore.set(offer.store, offer);
  }

  const byDate = new Map<
    string,
    Array<{ store: Store; point: PricePoint }>
  >();

  for (const [store, points] of storeEntries) {
    if (!points) continue;
    for (const point of points) {
      const list = byDate.get(point.date);
      if (list) {
        list.push({ store, point });
      } else {
        byDate.set(point.date, [{ store, point }]);
      }
    }
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  return sortedDates.map((date) => {
    const entries = byDate.get(date) ?? [];
    const inStockEntries = entries.filter(
      (e) => e.point.inStock && e.point.price > 0
    );

    if (inStockEntries.length === 0) {
      const refMrp = entries[0]?.point.mrp ?? 0;
      return {
        date,
        price: null,
        effectivePrice: null,
        mrp: refMrp,
        inStock: false,
        bestStore: null,
      };
    }

    let minEntry = inStockEntries[0];
    for (const entry of inStockEntries) {
      if (entry.point.price < minEntry.point.price) {
        minEntry = entry;
      }
    }

    let minEffective = Infinity;
    for (const entry of inStockEntries) {
      const eff = bestEffectiveForStore(
        entry.point.price,
        offerByStore.get(entry.store)
      );
      if (eff < minEffective) {
        minEffective = eff;
      }
    }

    return {
      date,
      price: minEntry.point.price,
      effectivePrice: Number.isFinite(minEffective)
        ? minEffective
        : minEntry.point.price,
      mrp: minEntry.point.mrp,
      inStock: true,
      bestStore: minEntry.store,
    };
  });
}

export function sliceSeriesByDays(
  series: DailyPricePoint[],
  days: 30 | 90 | 180
): DailyPricePoint[] {
  if (series.length <= days) return series;
  return series.slice(series.length - days);
}

export function extractOosSpans(series: DailyPricePoint[]): OosSpan[] {
  const spans: OosSpan[] = [];
  let currentStart: string | null = null;
  let currentEnd: string | null = null;
  let count = 0;

  for (const pt of series) {
    if (!pt.inStock) {
      if (!currentStart) currentStart = pt.date;
      currentEnd = pt.date;
      count += 1;
    } else if (currentStart && currentEnd) {
      spans.push({ startDate: currentStart, endDate: currentEnd, days: count });
      currentStart = null;
      currentEnd = null;
      count = 0;
    }
  }
  if (currentStart && currentEnd) {
    spans.push({ startDate: currentStart, endDate: currentEnd, days: count });
  }
  return spans;
}
