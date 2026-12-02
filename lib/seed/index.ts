import type {
  GuardWatch,
  Order,
  PriceAlert,
  PriceHistoryByProduct,
  ReviewsByProduct,
  SampleReceipt,
  StoreOffersByProduct,
  Product,
} from "@/lib/types";
import { SEED_PRODUCTS } from "./products";
import {
  generateSeedPriceHistory,
  generateSeedStoreOffers,
} from "./priceHistory";
import { generateSeedReviews } from "./reviews";
import {
  generateSeedGuardWatches,
  generateSeedOrders,
  generateSeedPriceAlerts,
} from "./orders";
import { generateSeedReceiptSamples } from "./receiptsSamples";

export interface SeedBundle {
  products: Product[];
  priceHistory: PriceHistoryByProduct;
  storeOffers: StoreOffersByProduct;
  reviews: ReviewsByProduct;
  orders: Order[];
  priceAlerts: PriceAlert[];
  guardWatches: GuardWatch[];
  receiptSamples: SampleReceipt[];
  avoidedOverpaySavings: number;
}

export function createSeedBundle(anchorDate: Date = new Date()): SeedBundle {
  const priceHistory = generateSeedPriceHistory(anchorDate);
  const storeOffers = generateSeedStoreOffers(priceHistory);
  const reviews = generateSeedReviews(anchorDate);
  const orders = generateSeedOrders(anchorDate);
  const priceAlerts = generateSeedPriceAlerts(anchorDate);
  const guardWatches = generateSeedGuardWatches(orders, anchorDate);
  const receiptSamples = generateSeedReceiptSamples(anchorDate);

  return {
    products: SEED_PRODUCTS,
    priceHistory,
    storeOffers,
    reviews,
    orders,
    priceAlerts,
    guardWatches,
    receiptSamples,
    // Seeded starting savings from prior acted fake-hike avoidance / alert hit
    avoidedOverpaySavings: 1850,
  };
}

export {
  SEED_PRODUCTS,
  generateSeedPriceHistory,
  generateSeedStoreOffers,
  generateSeedReviews,
  generateSeedOrders,
  generateSeedPriceAlerts,
  generateSeedGuardWatches,
  generateSeedReceiptSamples,
};
