import type { Product, Review, StoreOffer } from "@/lib/types";
import type { ResolvedProduct } from "@/lib/urlParse";

export type DataMode = "live" | "demo";

/** Identifies one Google product/variant offer: the shopping page token when we have it. */
export interface ProductRef {
  pageToken?: string;
  productId?: string;
  /** Thumbnail carried over from the search result so the banner still has an image. */
  thumbnail?: string;
}

export interface OfferSearch {
  offers: StoreOffer[];
  ref?: ProductRef;
}

export interface PriceProvider {
  resolve(url: string, signal?: AbortSignal): Promise<ResolvedProduct>;
  getOffers(query: string, signal?: AbortSignal): Promise<OfferSearch>;
  /** Raw `google_product` response body for a search hit or variant token. */
  getProductDetails?(ref: ProductRef, signal?: AbortSignal): Promise<unknown>;
}

export type ListingSnapshot = {
  variant_key: string; store: StoreOffer["store"]; price: number; effective_price: number;
  comparison_price?: number | null; mrp: number | null; in_stock: boolean | null; fetched_at: string;
};

/**
 * Everything the Pre-Check page needs to render a live product in the demo
 * report layout. Every field is mapped from the Google product response; nothing
 * is invented (unknown fees stay 0, unknown bank offers stay empty).
 */
export interface LiveDetails {
  /** Banner, brand, image and the variant pills. */
  product: Product;
  /** History/snapshot key of the variant these details describe. */
  variantKey: string;
  /** variantId -> page_token so a pill click can lazily fetch that variant. */
  variantTokens: Record<string, string>;
  /** Offers taken from the Google `stores` list (net effective price included). */
  offers: (StoreOffer & { netEffective: number })[];
  /** Sampled `user_reviews` for this product. */
  reviews: Review[];
  /** Google's aggregate rating and review count for the whole product. */
  rating: number | null;
  reviewCount: number;
  /** Google price-insights rows for this variant (saved snapshots are merged in later). */
  history: ListingSnapshot[];
  /** Typical price range, when the response provides one or enough history to derive it. */
  typicalRange: { low: number; high: number } | null;
}

export interface ProductResult {
  product: ResolvedProduct;
  offers: (StoreOffer & { netEffective: number })[];
  source: DataMode;
  fetchedAt: string;
  cached: boolean;
  quotaReached?: boolean;
  snapshots?: ListingSnapshot[];
  /** Live products only: present when the product-details call succeeded. */
  details?: LiveDetails;
}
