import { describe, expect, it } from "vitest";
import { differenceInCalendarDays } from "date-fns";
import { getCountdownStatus, parseDateSafe, toLocalISODate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { deriveNotifications } from "@/lib/notifications";
import { hashString, mulberry32 } from "@/lib/prng";
import { createSeedBundle } from "@/lib/seed";
import { selectTotalSavedViaCartIQ, useCartIQStore } from "@/lib/store";

const FIXED_NOW = new Date("2026-12-02T10:00:00+05:30");

describe("PRNG and Formatting Utilities", () => {
  it("produces deterministic sequences from mulberry32", () => {
    const a = mulberry32(hashString("cartiq-seed-test"));
    const b = mulberry32(hashString("cartiq-seed-test"));
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it("formats INR in Indian locale grouping", () => {
    expect(formatINR(129999)).toBe("₹1,29,999");
    expect(formatINR(44999)).toBe("₹44,999");
    expect(formatINR(649)).toBe("₹649");
  });

  it("classifies countdown tiers accurately", () => {
    const plus96h = new Date(FIXED_NOW.getTime() + 96 * 3600000).toISOString();
    const plus48h = new Date(FIXED_NOW.getTime() + 48 * 3600000).toISOString();
    const plus18h = new Date(FIXED_NOW.getTime() + 18 * 3600000).toISOString();
    const minus12h = new Date(FIXED_NOW.getTime() - 12 * 3600000).toISOString();

    expect(getCountdownStatus(plus96h, FIXED_NOW).tier).toBe("neutral");
    expect(getCountdownStatus(plus48h, FIXED_NOW).tier).toBe("warn");
    expect(getCountdownStatus(plus18h, FIXED_NOW).tier).toBe("urgent");
    expect(getCountdownStatus(minus12h, FIXED_NOW).tier).toBe("overdue");
  });
});

describe("Seed Data Invariants", () => {
  it("is completely deterministic for a given anchor date", () => {
    const first = createSeedBundle(FIXED_NOW);
    const second = createSeedBundle(FIXED_NOW);
    expect(first).toEqual(second);
  });

  it("includes at least 6 products with 180-day per-variant per-store history", () => {
    const seed = createSeedBundle(FIXED_NOW);
    expect(seed.products.length).toBeGreaterThanOrEqual(6);

    for (const product of seed.products) {
      expect(product.variants.length).toBeGreaterThanOrEqual(2);
      for (const variant of product.variants) {
        const stores = seed.priceHistory[product.id]?.[variant.id];
        expect(stores).toBeDefined();
        const storeEntries = Object.values(stores ?? {});
        expect(storeEntries.length).toBeGreaterThanOrEqual(2);
        for (const pts of storeEntries) {
          expect(pts).toHaveLength(180);
        }
      }
    }
  });

  it("models pre-sale fake hike on S24 FE 128GB and OOS isolation on 256GB", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const hist128 =
      seed.priceHistory["prod-s24-fe"]["s24fe-128-graphite"]["Amazon India"] ??
      [];
    const hist256Stores = Object.values(
      seed.priceHistory["prod-s24-fe"]["s24fe-256-blue"] ?? {}
    );

    // Check 128GB pre-sale hike (days 164..168 vs pre-hike days 134..163)
    const preHikeAvg =
      hist128.slice(134, 164).reduce((s, p) => s + p.price, 0) / 30;
    const hikePeak = Math.max(...hist128.slice(164, 169).map((p) => p.price));
    const salePoint = hist128[169];
    const hikePct = ((hikePeak - preHikeAvg) / preHikeAvg) * 100;
    const saleAdvertisedDisc =
      ((salePoint.mrp - salePoint.price) / salePoint.mrp) * 100;
    const priorAdvertisedDisc =
      ((hist128[168].mrp - hist128[168].price) / hist128[168].mrp) * 100;

    expect(hikePct).toBeGreaterThanOrEqual(12);
    expect(saleAdvertisedDisc - priorAdvertisedDisc).toBeGreaterThanOrEqual(25);
    expect(
      Math.abs(salePoint.price - preHikeAvg) / preHikeAvg
    ).toBeLessThanOrEqual(0.06);

    // Check 256GB 9-day OOS stretch across ALL stores (days 95..103) while 128GB stays in stock
    for (let day = 95; day <= 103; day += 1) {
      expect(hist128[day].inStock).toBe(true);
      for (const storePts of hist256Stores) {
        expect(storePts?.[day].inStock).toBe(false);
      }
    }

    // Verify today's best in-stock offer matches day 179 price history
    const today128Offers = (seed.storeOffers["prod-s24-fe"] ?? []).filter(
      (o) => o.variantId === "s24fe-128-graphite" && o.inStock
    );
    const minOffer128 = Math.min(...today128Offers.map((o) => o.price));
    expect(minOffer128).toBe(hist128[179].price);
  });

  it("generates credible hero reviews and suspicious boAt reviews", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const heroReviews = seed.reviews["prod-s24-fe"] ?? [];
    const boatReviews = seed.reviews["prod-boat-141"] ?? [];

    expect(heroReviews.length).toBeGreaterThanOrEqual(60);
    expect(boatReviews.length).toBeGreaterThanOrEqual(60);

    const heroVerifiedShare =
      heroReviews.filter((r) => r.verifiedPurchase).length / heroReviews.length;
    const boatUnverifiedShare =
      boatReviews.filter((r) => !r.verifiedPurchase).length / boatReviews.length;

    expect(heroVerifiedShare).toBeGreaterThan(0.85);
    expect(boatUnverifiedShare).toBeGreaterThan(0.3);

    // Verify 48h burst in suspicious reviews
    const sortedDates = boatReviews
      .map((r) => new Date(r.date).getTime())
      .sort((a, b) => a - b);
    let maxIn48h = 0;
    for (let i = 0; i < sortedDates.length; i += 1) {
      let j = i;
      while (
        j < sortedDates.length &&
        sortedDates[j] - sortedDates[i] <= 48 * 3600 * 1000
      ) {
        j += 1;
      }
      maxIn48h = Math.max(maxIn48h, j - i);
    }
    expect(maxIn48h).toBeGreaterThanOrEqual(40);
  });

  it("engineers all required order, refund, warranty, arbitrage, and leak states", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const todayIso = toLocalISODate(FIXED_NOW);

    // Orders count & category breadth
    expect(seed.orders.length).toBeGreaterThanOrEqual(14);
    const categories = new Set(seed.orders.map((o) => o.category));
    expect(categories.has("Electronics")).toBe(true);
    expect(categories.has("Fashion")).toBe(true);
    expect(categories.has("Groceries")).toBe(true);
    expect(categories.has("Subscriptions")).toBe(true);

    // Return windows: >=2 closing in <=48h, >=1 closing in ~5d, >=1 closed
    const countdowns = seed.orders
      .filter(
        (o) =>
          o.returnDeadline &&
          o.refund?.status !== "pending" &&
          o.refund?.status !== "credited"
      )
      .map((o) => getCountdownStatus(o.returnDeadline, FIXED_NOW));
    expect(
      countdowns.filter((c) => c.hoursLeft > 0 && c.hoursLeft <= 48).length
    ).toBeGreaterThanOrEqual(2);
    expect(
      countdowns.filter((c) => c.hoursLeft > 72).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      countdowns.filter((c) => c.tier === "overdue").length
    ).toBeGreaterThanOrEqual(1);

    // Pending refunds: 1 on track + 1 overdue + 1 credited
    const pending = seed.orders.filter((o) => o.refund?.status === "pending");
    const credited = seed.orders.filter((o) => o.refund?.status === "credited");
    expect(pending.length).toBe(2);
    expect(credited.length).toBeGreaterThanOrEqual(1);
    expect(
      pending.some((o) => (o.refund?.expectedBy ?? "") < todayIso)
    ).toBe(true);
    expect(
      pending.some((o) => (o.refund?.expectedBy ?? "") >= todayIso)
    ).toBe(true);

    // Warranties: healthy (>30d), expiring (<=30d), expired (<0d)
    const warrantyDays = seed.orders
      .filter((o) => Boolean(o.warranty))
      .map((o) => {
        const exp = parseDateSafe(o.warranty?.expiresOn);
        return exp ? differenceInCalendarDays(exp, FIXED_NOW) : 0;
      });
    expect(warrantyDays.some((d) => d > 300)).toBe(true);
    expect(warrantyDays.some((d) => d > 90 && d < 250)).toBe(true);
    expect(warrantyDays.some((d) => d >= 0 && d <= 30)).toBe(true);
    expect(warrantyDays.some((d) => d < 0)).toBe(true);

    // Post-buy arbitrage watches: 1 active drop + 2 monitored with no drop
    expect(
      seed.guardWatches.filter((w) => w.livePrice < w.paidPrice).length
    ).toBe(1);
    expect(
      seed.guardWatches.filter((w) => w.livePrice === w.paidPrice).length
    ).toBe(2);

    // Starting alerts & receipt samples
    expect(seed.priceAlerts.length).toBeGreaterThanOrEqual(1);
    expect(seed.receiptSamples).toHaveLength(5);

    // Derived notifications cover key severities & kinds
    const notifs = deriveNotifications(
      {
        orders: seed.orders,
        guardWatches: seed.guardWatches,
        priceAlerts: seed.priceAlerts,
        products: seed.products,
        storeOffers: seed.storeOffers,
        readNotificationIds: [],
      },
      FIXED_NOW
    );
    const kinds = new Set(notifs.map((n) => n.kind));
    expect(kinds.has("price-drop")).toBe(true);
    expect(kinds.has("refund-overdue")).toBe(true);
    expect(kinds.has("return-closing")).toBe(true);
    expect(kinds.has("warranty-expiring")).toBe(true);
    expect(kinds.has("leak")).toBe(true);
  });
});

describe("Zustand Store Actions", () => {
  it("hydrates, simulates price drops, marks refunds credited, and resets demo data", () => {
    useCartIQStore.getState().resetDemoData();
    const initial = useCartIQStore.getState();

    expect(initial.orders.length).toBeGreaterThanOrEqual(14);
    expect(selectTotalSavedViaCartIQ(initial)).toBeGreaterThan(0);

    // Simulate price drop on an eligible waiting watch
    const dropped = useCartIQStore.getState().simulatePriceDrop();
    expect(dropped).toBeGreaterThanOrEqual(1);

    // Mark overdue refund credited
    useCartIQStore.getState().markRefundCredited("ord-refund-overdue");
    const updatedOrder = useCartIQStore
      .getState()
      .orders.find((o) => o.id === "ord-refund-overdue");
    expect(updatedOrder?.refund?.status).toBe("credited");

    // Add price alert and simulate hit
    const alert = useCartIQStore.getState().addPriceAlert({
      productId: "prod-sony-xm5",
      variantId: "xm5-black",
      targetPrice: 22990,
      store: "Amazon India",
    });
    expect(
      useCartIQStore.getState().priceAlerts.some((a) => a.id === alert.id)
    ).toBe(true);

    // Reset restores initial state
    useCartIQStore.getState().resetDemoData();
    const reset = useCartIQStore.getState();
    const resetOrder = reset.orders.find((o) => o.id === "ord-refund-overdue");
    expect(resetOrder?.refund?.status).toBe("pending");
    expect(reset.priceAlerts.some((a) => a.id === alert.id)).toBe(false);
  });
});
