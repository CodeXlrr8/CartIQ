import { expect, it } from "vitest";
import { computePurchaseVerdict, computeReviewCredibility } from "@/lib/credibility";
import { computePriceStats, detectFakeHikes, resolveCatalogQuery, type DailyPricePoint } from "@/lib/pricing";
import { SEED_PRODUCTS } from "@/lib/seed";

it("keeps hike days in the average without reporting them as a genuine low", () => {
  const point: DailyPricePoint = { date: "2026-10-01", price: 105, effectivePrice: 100, mrp: 120, inStock: true, bestStore: "Croma" };
  const flagged = new Set([point.date]);
  expect(computePriceStats([point], flagged)).toMatchObject({
    average: 105, highest: 105, genuineLowestDate: null,
  });
  const next = { ...point, date: "2026-10-02", price: 110 };
  expect(computePriceStats([point, next], flagged)).toMatchObject({
    average: 108, highest: 110, genuineLowest: 110, genuineLowestDate: next.date,
  });
});

it("requires more than a brand name to identify an unknown product URL", () => {
  expect(resolveCatalogQuery("https://example.com/sony/unlisted-speaker", SEED_PRODUCTS).matched).toBe(false);
  expect(resolveCatalogQuery("https://shop.example/samsung-galaxy-s25", SEED_PRODUCTS).matched).toBe(false);
  expect(resolveCatalogQuery("https://shop.example/samsung-galaxy-s24-fe", SEED_PRODUCTS).product?.id).toBe("prod-s24-fe");
});

it("detects independent MRP-driven sale windows at a constant selling price", () => {
  const series: DailyPricePoint[] = Array.from({length: 90}, (_, day) => {
    const inHike = [35, 75].some(start => day >= start && day < start + 3);
    return {
      date: new Date(Date.UTC(2026, 0, day + 1)).toISOString().slice(0, 10),
      price: 100, effectivePrice: 100, inStock: true, bestStore: "Croma",
      mrp: day === 38 || day === 78 ? 200 : inHike ? 110 : 100,
    };
  });
  expect(detectFakeHikes(series).zones.map(zone => zone.saleStart))
    .toEqual([series[38].date, series[78].date]);
});

it("explains a credibility-only Wait at the genuine low", () => {
  const priceStats = computePriceStats([{ date: "2026-12-02", price: 100, mrp: 100,
    effectivePrice: 100, inStock: true, bestStore: "Croma" }]);
  const result = computePurchaseVerdict({ credibility: computeReviewCredibility([]),
    priceStats, hikeDetection: detectFakeHikes([]) });
  expect(result.verdict).toBe("Wait");
  expect(result.summary).toMatch(/credibility/i);
});
