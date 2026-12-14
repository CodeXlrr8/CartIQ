import { subDays } from "date-fns";
import { describe, expect, it } from "vitest";
import { detectSpendLeaks, computeSpendSummary } from "@/lib/analytics";
import {
  computePurchaseVerdict,
  computeReviewCredibility,
} from "@/lib/credibility";
import {
  buildRefundNudgeMessage,
  evaluateArbitrageWatch,
  evaluateRefundItem,
  evaluateWarranty,
  getSortedReturnWatchlist,
  partitionArbitrageWatches,
} from "@/lib/guard";
import {
  buildVariantDailySeries,
  calculateBankOfferDiscount,
  computeNetEffectivePrice,
  computePriceStats,
  detectFakeHikes,
  resolveCatalogQuery,
  sliceSeriesByDays,
} from "@/lib/pricing";
import { createSeedBundle } from "@/lib/seed";
import type { BankOffer, GuardWatch, Order, Review } from "@/lib/types";

const FIXED_NOW = new Date("2026-12-02T10:00:00+05:30");

describe("Pricing Algorithms (lib/pricing)", () => {
  it("excludes out-of-stock days from series and stats while preserving hike days in highest/average", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const s24_256 = buildVariantDailySeries(
      seed.priceHistory["prod-s24-fe"]["s24fe-256-blue"],
      (seed.storeOffers["prod-s24-fe"] ?? []).filter(
        (o) => o.variantId === "s24fe-256-blue"
      )
    );

    const oosPoints = s24_256.filter((p) => !p.inStock);
    expect(oosPoints).toHaveLength(9);
    for (const pt of oosPoints) {
      expect(pt.price).toBeNull();
      expect(pt.effectivePrice).toBeNull();
    }

    const stats256 = computePriceStats(s24_256);
    expect(stats256.oosDays).toBe(9);
    expect(stats256.inStockDays).toBe(171);
    // Stale OOS low price (~33,599) must NOT leak into genuineLowest (47,999)
    expect(stats256.genuineLowest).toBe(47999);

    // 128GB variant keeps hike days for highest & average, excludes them from genuineLowest
    const s24_128 = buildVariantDailySeries(
      seed.priceHistory["prod-s24-fe"]["s24fe-128-graphite"]
    );
    const hikes128 = detectFakeHikes(s24_128);
    expect(hikes128.detected).toBe(true);
    expect(hikes128.latestZone).not.toBeNull();
    expect(hikes128.latestZone!.hikePct).toBeGreaterThanOrEqual(15);
    expect(hikes128.latestZone!.advertisedDiscountPct).toBeGreaterThanOrEqual(30);
    expect(hikes128.latestZone!.trueDiscountPct).toBeLessThanOrEqual(8);

    const stats128 = computePriceStats(s24_128, hikes128.flaggedDates);
    expect(stats128.highest).toBeGreaterThanOrEqual(53000);
    expect(stats128.genuineLowest).toBeLessThan(stats128.current);
  });

  it("does not false-positive hike detection on genuine discounts", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const s24_256 = buildVariantDailySeries(
      seed.priceHistory["prod-s24-fe"]["s24fe-256-blue"]
    );
    const sonyBlack = buildVariantDailySeries(
      seed.priceHistory["prod-sony-xm5"]["xm5-black"]
    );

    expect(detectFakeHikes(s24_256).detected).toBe(false);
    expect(detectFakeHikes(sonyBlack).detected).toBe(false);
  });

  it("preserves hike zone detection even when viewing the 30-day chart window", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const full128 = buildVariantDailySeries(
      seed.priceHistory["prod-s24-fe"]["s24fe-128-graphite"]
    );
    const slice30 = sliceSeriesByDays(full128, 30);
    const hikes30 = detectFakeHikes(full128, slice30[0].date);
    expect(hikes30.detected).toBe(true);
  });

  it("computes net effective price with bank caps, overrides, and zero clamping", () => {
    const pctOffer: BankOffer = {
      label: "10% HDFC",
      type: "percent",
      value: 10,
      cap: 1500,
    };
    const flatOffer: BankOffer = {
      label: "₹750 UPI",
      type: "flat",
      value: 750,
    };

    expect(calculateBankOfferDiscount(44499, pctOffer)).toBe(1500);
    expect(calculateBankOfferDiscount(8000, pctOffer)).toBe(800);
    expect(calculateBankOfferDiscount(500, flatOffer)).toBe(500);

    const best = computeNetEffectivePrice({
      price: 44499,
      deliveryFee: 0,
      platformFee: 19,
      bankOffers: [flatOffer, pctOffer],
    });
    expect(best.appliedOfferIndex).toBe(1);
    expect(best.bankDiscount).toBe(1500);
    expect(best.netEffective).toBe(44499 + 19 - 1500);

    const manualFlat = computeNetEffectivePrice(
      {
        price: 44499,
        deliveryFee: 0,
        platformFee: 19,
        bankOffers: [flatOffer, pctOffer],
      },
      0
    );
    expect(manualFlat.bankDiscount).toBe(750);
    expect(manualFlat.netEffective).toBe(44499 + 19 - 750);

    const noOffer = computeNetEffectivePrice(
      {
        price: 400,
        deliveryFee: 25,
        platformFee: 9,
        bankOffers: [flatOffer],
      },
      -1
    );
    expect(noOffer.bankDiscount).toBe(0);
    expect(noOffer.netEffective).toBe(434);
  });

  it("resolves URLs, ASIN/FSN IDs, fuzzy queries, and unknown URLs", () => {
    const seed = createSeedBundle(FIXED_NOW);

    const amazonMatch = resolveCatalogQuery(
      "https://www.amazon.in/dp/B0DF6S24FE?ref=hero",
      seed.products
    );
    expect(amazonMatch.matched).toBe(true);
    expect(amazonMatch.product?.id).toBe("prod-s24-fe");

    const variantHintMatch = resolveCatalogQuery(
      "samsung galaxy s24 fe 256gb",
      seed.products
    );
    expect(variantHintMatch.matched).toBe(true);
    expect(variantHintMatch.variant?.id).toBe("s24fe-256-blue");

    const unknownUrl = resolveCatalogQuery(
      "https://www.amazon.in/dp/B0UNKNOWN999",
      seed.products
    );
    expect(unknownUrl.matched).toBe(false);
    expect(unknownUrl.product).toBeNull();
    expect(unknownUrl.suggestions.length).toBeGreaterThan(0);
  });
});

describe("Review Credibility & Purchase Verdict (lib/credibility)", () => {
  it("scores hero products high and suspicious boAt earbuds low with flags", () => {
    const seed = createSeedBundle(FIXED_NOW);

    const heroCred = computeReviewCredibility(seed.reviews["prod-s24-fe"]);
    expect(heroCred.score).toBeGreaterThanOrEqual(75);
    expect(heroCred.tier).toBe("high");
    expect(heroCred.flags).toHaveLength(0);

    const boatCred = computeReviewCredibility(seed.reviews["prod-boat-141"]);
    expect(boatCred.score).toBeLessThan(45);
    expect(boatCred.tier).toBe("low");
    expect(boatCred.flags.some((f) => f.includes("Review burst"))).toBe(true);
    expect(boatCred.flags.some((f) => f.includes("unverified"))).toBe(true);
    expect(boatCred.flags.some((f) => f.includes("Repetitive phrasing"))).toBe(
      true
    );
  });

  it("produces Wait for S24 FE 128GB, Buy Now for S24 FE 256GB & Sony XM5, and Avoid for boAt 141", () => {
    const seed = createSeedBundle(FIXED_NOW);

    const evaluate = (productId: string, variantId: string) => {
      const series = buildVariantDailySeries(
        seed.priceHistory[productId][variantId]
      );
      const hikeDetection = detectFakeHikes(series);
      const priceStats = computePriceStats(series, hikeDetection.flaggedDates);
      const credibility = computeReviewCredibility(seed.reviews[productId]);
      return computePurchaseVerdict({ credibility, priceStats, hikeDetection });
    };

    const s24_128 = evaluate("prod-s24-fe", "s24fe-128-graphite");
    expect(s24_128.verdict).toBe("Wait");

    const s24_256 = evaluate("prod-s24-fe", "s24fe-256-blue");
    expect(s24_256.verdict).toBe("Buy Now");

    const sony = evaluate("prod-sony-xm5", "xm5-black");
    expect(sony.verdict).toBe("Buy Now");

    const boat = evaluate("prod-boat-141", "boat141-black");
    expect(boat.verdict).toBe("Avoid");
  });

  it("triggers Avoid when price > 15% above genuine low combined with hike flag", () => {
    const credibleReviews: Review[] = Array.from({ length: 10 }, (_, i) => ({
      id: `r-${i}`,
      rating: i % 2 === 0 ? 5 : 4,
      text: `Distinct verified customer opinion number ${i} about hardware quality`,
      date: `2026-10-${String(i + 1).padStart(2, "0")}T10:00:00Z`,
      verifiedPurchase: true,
      reviewer: `User ${i}`,
    }));
    const credibility = computeReviewCredibility(credibleReviews);
    const verdict = computePurchaseVerdict({
      credibility,
      priceStats: {
        highest: 60000,
        average: 48000,
        genuineLowest: 40000,
        genuineLowestDate: "2026-10-01",
        current: 47000,
        pctAboveLowest: 17.5,
        inStockDays: 100,
        oosDays: 0,
      },
      hikeDetection: {
        detected: true,
        zones: [],
        latestZone: null,
        flaggedDates: new Set(),
      },
    });
    expect(verdict.verdict).toBe("Avoid");
  });
});

describe("Post-Guard & Spend Analytics (lib/guard, lib/analytics)", () => {
  it("evaluates post-buy arbitrage eligibility and partitions active vs monitoring watches", () => {
    const seed = createSeedBundle(FIXED_NOW);
    const { activeAlerts, monitoring } = partitionArbitrageWatches(
      seed.guardWatches,
      seed.orders,
      FIXED_NOW
    );

    expect(activeAlerts).toHaveLength(1);
    expect(activeAlerts[0].order.id).toBe("ord-sony-xm5");
    expect(activeAlerts[0].savings).toBe(2500);
    expect(monitoring).toHaveLength(2);

    // Expired return window disables eligibility
    const expiredOrder: Order = {
      ...seed.orders[0],
      id: "ord-expired",
      returnDeadline: "2026-11-20",
    };
    const expiredWatch: GuardWatch = {
      orderId: "ord-expired",
      itemIndex: 0,
      paidPrice: 20000,
      monitorUntil: "2026-12-10",
      livePrice: 17000,
      lastChecked: "2026-12-02",
    };
    const res = evaluateArbitrageWatch(expiredWatch, expiredOrder, FIXED_NOW);
    expect(res?.eligible).toBe(false);
  });

  it("evaluates returns, overdue refunds, nudge message, and warranty thresholds", () => {
    const seed = createSeedBundle(FIXED_NOW);

    const watchlist = getSortedReturnWatchlist(seed.orders, FIXED_NOW);
    expect(watchlist.length).toBeGreaterThanOrEqual(4);
    expect(watchlist[0].countdown.hoursLeft).toBeLessThanOrEqual(24);

    const overdueOrder = seed.orders.find((o) => o.id === "ord-refund-overdue")!;
    const evalRefund = evaluateRefundItem(overdueOrder, FIXED_NOW);
    expect(evalRefund?.isOverdue).toBe(true);
    expect(evalRefund?.overdueDays).toBeGreaterThanOrEqual(5);
    expect(buildRefundNudgeMessage(overdueOrder)).toContain(overdueOrder.orderNo);

    const warranties = seed.orders
      .map((o) => evaluateWarranty(o, FIXED_NOW))
      .filter((w): w is NonNullable<typeof w> => w !== null);
    expect(warranties.some((w) => w.status === "healthy")).toBe(true);
    expect(warranties.some((w) => w.status === "expiring")).toBe(true);
    expect(warranties.some((w) => w.status === "expired")).toBe(true);
  });

  it("computes spend summaries, duplicate purchases, and annualized subscriptions", () => {
    const seed = createSeedBundle(FIXED_NOW);

    const spendMonth = computeSpendSummary(seed.orders, "month", FIXED_NOW);
    const spendAll = computeSpendSummary(seed.orders, "all", FIXED_NOW);
    expect(spendMonth.totalSpend).toBeGreaterThan(0);
    expect(spendAll.totalSpend).toBeGreaterThan(spendMonth.totalSpend);
    expect(spendMonth.sparkline).toHaveLength(6);
    expect(spendMonth.categories.length).toBeGreaterThanOrEqual(4);
    const previous = computeSpendSummary(seed.orders, "month", subDays(FIXED_NOW, 30));
    expect(previous.categories.length).toBeGreaterThanOrEqual(3);
    expect(spendMonth.previousPeriodSpend).toBe(previous.totalSpend);
    expect(spendMonth.sparkline.reduce((sum, point) => sum + point.amount, 0)).toBe(spendMonth.totalSpend);

    const leaks = detectSpendLeaks(seed.orders);
    expect(leaks.duplicates.length).toBeGreaterThanOrEqual(1);
    expect(leaks.duplicates[0].stores).toContain("Amazon India");
    expect(leaks.duplicates[0].stores).toContain("Flipkart");
    expect(leaks.subscriptions.length).toBeGreaterThanOrEqual(3);
    expect(leaks.totalAnnualizedSubscriptions).toBeGreaterThan(10000);
  });
});
