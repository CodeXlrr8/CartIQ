import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as variantRoute } from "@/app/api/product/variant/route";
import {
  mapProductDetails,
  pageTokenFromLink,
  parseAmount,
  parseGoogleDate,
  parseRelativeDate,
} from "@/lib/providers/liveMap";
import { lookup } from "@/lib/providers/lookup";
import type { ListingSnapshot } from "@/lib/providers/types";
import { canScoreCredibility, computeReviewCredibility, computePurchaseVerdict, MIN_REVIEWS_FOR_CREDIBILITY } from "@/lib/credibility";
import { computePriceStats, detectHikesWithGate, emptyHikes, liveSeries, medianPrice } from "@/lib/pricing";

/** Saved by scripts/capture-live-fixtures.mjs: the only live data these tests see. */
const fixture = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
const searchFixture = () => fixture("live-search.json");
const productFixture = () => fixture("live-product.json");

/** google_shopping requests get the search fixture, google_product requests the offer view. */
function mockSerpApi() {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://serpapi.com");
    return Response.json(url.searchParams.get("engine") === "google_product" ? productFixture() : searchFixture());
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

const blueToken = () => pageTokenFromLink(
  productFixture().product_results.variants[0].items[2].serpapi_google_product_link
);

beforeEach(() => {
  for (const key of ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "LIVE_MONTHLY_BUDGET"])
    vi.stubEnv(key, "");
  vi.stubEnv("SERPAPI_KEY", "test-only");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("maps the saved google_product fixture into banner, variants, offers, reviews and history", () => {
  const details = mapProductDetails(productFixture(), { id: "live:Other:fixture", pageToken: blueToken() });
  expect(details).not.toBeNull();
  // Banner: title, parsed brand, live image and the selected variant.
  expect(details!.product).toMatchObject({
    title: expect.stringContaining("Sony WH-1000XM5"), brand: "Sony", category: "Electronics",
  });
  expect(details!.product.image).toMatch(/^https:\/\//);
  // Google marks Black selected, but Black shares Any Colour's view token and is
  // deduped away: the survivor pill carries the selected view.
  expect(details!.variantKey).toBe("any colour");
  // A selected item with its own pill resolves to it (simulated variant view).
  const blueView = productFixture();
  for (const group of blueView.product_results.variants)
    for (const item of group.items ?? []) item.selected = item.name === "Blue";
  expect(mapProductDetails(blueView, { id: "live:Other:fixture", pageToken: "stale-token" })!.variantKey).toBe("blue");
  // Without a marker, the requested token picks the pill (same-response case).
  const noMarker = productFixture();
  for (const group of noMarker.product_results.variants)
    for (const item of group.items ?? []) delete item.selected;
  expect(mapProductDetails(noMarker, { id: "live:Other:fixture", pageToken: blueToken() })!.variantKey).toBe("blue");
  // Variants: one pill per distinct view — "Any Colour" and "Black" share a token.
  expect(details!.product.variants.map(v => v.label))
    .toEqual(["Any Colour", "Blue", "Midnight Blue", "Silver", "Silver, White", "Smoky Pink"]);
  expect(Object.keys(details!.variantTokens)).toHaveLength(6);
  // Offers: Google's stores, cheapest first, MRP only where an original price exists, no invented fees.
  expect(details!.offers.map(o => o.price)).toEqual([22163, 22990, 24999]);
  expect(details!.offers[0]).toMatchObject({
    seller: "AJIO.com", store: "Other", price: 22163, mrp: 34990, comparisonPrice: 34990,
    platformFee: 0, bankOffers: [], deliveryFee: 0, netEffective: 22163,
  });
  expect(details!.offers[1]).toMatchObject({ seller: "JioMart Electronic", mrp: null, inStock: null });
  // Reviews: Google's aggregate numbers plus the sampled review list.
  expect(details!.rating).toBe(4.6);
  expect(details!.reviewCount).toBe(23779);
  expect(details!.reviews).toHaveLength(6);
  expect(details!.reviews[0]).toMatchObject({ rating: expect.any(Number), reviewer: expect.any(String), text: expect.any(String) });
  // History: every price-insights row (18 + 25 + 72) plus a typical range.
  expect(details!.history).toHaveLength(18 + 25 + 72);
  expect(details!.history.every(row => row.variant_key === details!.variantKey)).toBe(true);
  expect(details!.typicalRange).not.toBeNull();
  expect(details!.typicalRange!.low).toBeLessThan(details!.typicalRange!.high);
});

it("parses Google dates, relative review dates, rupee amounts and page tokens", () => {
  expect(parseGoogleDate("Jun 9, 2026")).toBe("2026-06-09");
  expect(parseGoogleDate("Dec 12, 2025")).toBe("2025-12-12");
  expect(parseGoogleDate("not a date")).toBeNull();
  expect(parseRelativeDate("2 months ago")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(parseRelativeDate("sometime ago")).toBeNull();
  expect(parseAmount("₹22,990")).toBe(22990);
  expect(parseAmount("₹40 delivery")).toBe(40);
  expect(parseAmount("Free")).toBeNull();
  expect(pageTokenFromLink("https://serpapi.com/example?page_token=short")).toBeUndefined();
  expect(pageTokenFromLink("https://serpapi.com/example?product_id=1")).toBeUndefined();
  const token = blueToken();
  expect(token).toBeTruthy();
  expect(pageTokenFromLink(`https://serpapi.com/example?page_token=${token}`)).toBe(token);
});

it("fetches one search and one product page, then serves the repeat from cache", async () => {
  const fetcher = mockSerpApi();
  const first = await lookup({ q: "Sony WH-1000XM5", mode: "live" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(first).toMatchObject({ source: "live", cached: false });
  expect(first.product.productId.startsWith("live:")).toBe(true);
  expect(first.offers).toHaveLength(3);
  expect(first.offers[0].seller).toBe("AJIO.com");
  expect(first.details).toBeDefined();
  expect(Object.keys(first.details!.variantTokens)).toHaveLength(6);
  // One snapshot row per offer, keyed by the selected variant.
  expect(first.snapshots).toHaveLength(3);
  expect(first.snapshots!.every(row => row.variant_key === first.details!.variantKey)).toBe(true);
  // Repeat lookup: zero additional calls, history merged from the saved snapshots.
  const again = await lookup({ q: "Sony WH-1000XM5", mode: "live" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(again.cached).toBe(true);
  expect(again.details!.history.length).toBeGreaterThanOrEqual(first.details!.history.length);
});

it("opens one variant lazily and serves repeats from the variant cache", async () => {
  const fetcher = mockSerpApi();
  const token = blueToken()!;
  const request = () => variantRoute(new Request(
    "http://localhost/api/product/variant?" + new URLSearchParams({ token, product: "live:Other:variant-test" })
  ));
  const first = await (await request()).json();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(first).toMatchObject({ source: "live", cached: false });
  expect(first.details.variantKey).toBe("any colour"); // Black selected → shares Any Colour's token
  expect(first.offers).toHaveLength(3);
  expect(first.snapshots.length).toBeGreaterThanOrEqual(3);
  const repeat = await (await request()).json();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(repeat.cached).toBe(true);
  expect(repeat.details.variantKey).toBe("any colour");
});

it("refuses a credibility score below 20 sampled reviews", () => {
  const details = mapProductDetails(productFixture(), { id: "live:Other:fixture" })!;
  expect(details.reviews.length).toBeLessThan(MIN_REVIEWS_FOR_CREDIBILITY);
  expect(canScoreCredibility(details.reviews.length)).toBe(false);
  expect(canScoreCredibility(19)).toBe(false);
  expect(canScoreCredibility(20)).toBe(true);
  // The sample is mapped but never scored into a 0-100 number.
  const credibility = computeReviewCredibility(details.reviews);
  expect(credibility.metrics.totalReviews).toBe(details.reviews.length);
});

it("needs 7 priced days before hike detection runs, and still charts fewer", () => {
  const row: ListingSnapshot = {
    variant_key: "black", store: "Croma", price: 100, effective_price: 100,
    mrp: null, in_stock: null, fetched_at: "2026-12-01T12:00:00Z",
  };
  const single = liveSeries([row]);
  expect(single.series).toHaveLength(1);
  const shortGate = detectHikesWithGate(single.series);
  expect(shortGate.ready).toBe(false);
  expect(shortGate.hikes.detected).toBe(false);
  const threeDays = liveSeries([0, 1, 2].map(day => ({ ...row, fetched_at: `2026-12-0${day + 1}T12:00:00Z` })));
  expect(threeDays.count).toBe(3);
  expect(detectHikesWithGate(threeDays.series).ready).toBe(false);
  const week = liveSeries(Array.from({ length: 7 }, (_, day) => ({
    ...row, fetched_at: `2026-12-${String(day + 1).padStart(2, "0")}T12:00:00Z`,
  })));
  expect(detectHikesWithGate(week.series).ready).toBe(true);
});

it("stays a limited-confidence verdict until history and reviews are scoreable", () => {
  const details = mapProductDetails(productFixture(), { id: "live:Other:fixture" })!;
  const { series } = liveSeries(details.history.filter(row => row.variant_key === details.variantKey));
  const gate = detectHikesWithGate(series);
  expect(gate.ready).toBe(true); // fixture spans months of price-insights points
  expect(canScoreCredibility(details.reviews.length)).toBe(false); // …but the review sample stays thin
  const verdict = computePurchaseVerdict({
    credibility: computeReviewCredibility(details.reviews),
    priceStats: computePriceStats(series, gate.hikes.flaggedDates),
    hikeDetection: emptyHikes(),
    confidence: "limited",
    crossStoreMedian: medianPrice(details.offers.map(o => o.price)),
    typicalRange: details.typicalRange,
  });
  expect(verdict.confidence).toBe("limited");
  expect(verdict.reasons[0]).toMatch(/limited data/i);
  expect(verdict.reasons.join(" ")).toMatch(/cross-store median/i);
  expect(verdict.reasons.join(" ")).toMatch(/typical range/i);
  // The full path keeps its own confidence tag for demo products.
  const full = computePurchaseVerdict({
    credibility: computeReviewCredibility(details.reviews),
    priceStats: computePriceStats(series, gate.hikes.flaggedDates),
    hikeDetection: emptyHikes(),
  });
  expect(full.confidence).toBe("full");
});
