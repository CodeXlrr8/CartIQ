import type { ListingSnapshot } from "@/lib/providers/types";
import type { DailyPricePoint } from "./history";

/**
 * Variant key used to group saved snapshots: the storage/size words found in a
 * listing title, or "standard" when the listing does not name one.
 */
export function variantLabel(title: string) {
  const labels = title.toLowerCase().match(/\b\d+\s*(?:gb|tb)\b|\b(?:black|white|blue|green|silver|pink|purple|graphite|red|gold)\b/g);
  return labels?.map(label => label.replace(/\s/g, "")).sort().join(" ") || "standard";
}

/**
 * Folds observed price snapshots into one daily series: the cheapest in-stock
 * price per UTC day, with the effective price and the MRP seen that day. Days
 * without an observation become gaps (`price: null`, `inStock: false`).
 */
export function liveSeries(rows: ListingSnapshot[]) {
  const daily = new Map<string, DailyPricePoint>();
  for (const row of rows) {
    const date = new Date(row.fetched_at).toISOString().slice(0, 10);
    const point = daily.get(date) ?? { date, price: null, effectivePrice: null, mrp: 0, inStock: false, bestStore: null };
    if (row.in_stock !== false) {
      if (point.price === null || point.price > row.price) Object.assign(point, { price: row.price, mrp: row.mrp ?? row.comparison_price ?? 0, bestStore: row.store, inStock: true });
      point.effectivePrice = Math.min(point.effectivePrice ?? Infinity, row.effective_price);
    }
    daily.set(date, point);
  }
  const days = [...daily.keys()].sort();
  const series: DailyPricePoint[] = [];
  for (let t = Date.parse(days[0]); t <= Date.parse(days.at(-1)!); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    series.push(daily.get(date) ?? { date, price: null, effectivePrice: null, mrp: 0, inStock: false, bestStore: null });
  }
  return { series, count: days.length, start: days[0] };
}
