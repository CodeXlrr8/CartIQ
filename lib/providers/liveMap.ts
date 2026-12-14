import { z } from "zod";
import type { Category, Product, Review, StoreOffer, Variant } from "@/lib/types";
import { computeNetEffectivePrice } from "@/lib/pricing/netEffective";
import { mapStore } from "./storeMap";
import type { LiveDetails, ListingSnapshot } from "./types";

/**
 * Pure mapper from a raw SerpApi `google_product` (offer view) response into the
 * shapes the existing Pre-Check components already render.
 *
 * Field availability is taken from tests/fixtures/live-product.json, captured by
 * scripts/capture-live-fixtures.mjs. Nothing is invented: stores without an
 * original price get `mrp: null`, platform fees stay 0 and bank offers stay empty.
 */

export interface DetailsContext {
  /** Stable product id used by the report, alerts and snapshot storage. */
  id: string;
  /** Token of the requested variant, used to pick the selected pill. */
  pageToken?: string;
  /** Thumbnail from the shopping search, used when the product page has none. */
  thumbnail?: string;
}

const productResults = z.object({
  title: z.string().optional(),
  brand: z.string().nullish(),
  rating: z.number().nullish(),
  reviews: z.number().nullish(),
  thumbnails: z.array(z.string()).optional(),
  stores: z.array(z.unknown()).optional(),
  variants: z.array(z.unknown()).optional(),
  user_reviews: z.array(z.unknown()).optional(),
  price_insights: z.unknown().optional(),
  product_attributes: z.array(z.unknown()).optional(),
});
const envelope = z.object({ product_results: productResults.optional() });

const storeRow = z.object({
  name: z.string().optional(),
  link: z.string().nullish(),
  title: z.string().nullish(),
  rating: z.number().nullish(),
  reviews: z.number().nullish(),
  price: z.string().nullish(),
  extracted_price: z.number().nullish(),
  extracted_total: z.number().nullish(),
  shipping: z.string().nullish(),
  extracted_original_price: z.number().nullish(),
  original_price: z.string().nullish(),
  details_and_offers: z.array(z.string()).optional(),
});
const variantItem = z.object({
  name: z.string().optional(),
  // Google marks the view this response describes; pill tokens regenerate per response.
  selected: z.boolean().nullish(),
  serpapi_google_product_link: z.string().nullish(),
});
const variantGroup = z.object({ title: z.string().optional(), items: z.array(z.unknown()).optional() });
const userReview = z.object({
  title: z.string().nullish(),
  text: z.string().nullish(),
  user_name: z.string().nullish(),
  source: z.string().nullish(),
  rating: z.number().nullish(),
  date: z.string().nullish(),
});
const insight = z.object({
  stores: z.array(z.unknown()).optional(),
  lowest_price: z.number().nullish(),
  highest_price: z.number().nullish(),
  typical_price: z.number().nullish(),
});
const insightStore = z.object({ name: z.string().optional(), prices: z.array(z.unknown()).optional() });
const insightPrice = z.object({ date: z.string().optional(), price: z.number().nullish() });
const attribute = z.object({ name: z.string().optional(), value: z.string().nullish() });

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Jun 9, 2026" -> "2026-06-09". Locale independent, returns null when unparseable. */
export function parseGoogleDate(value?: string | null): string | null {
  if (!value) return null;
  const match = value.trim().match(/^([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})$/);
  if (!match) {
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : null;
  }
  const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase());
  const day = Number(match[2]);
  if (month < 0 || day < 1 || day > 31) return null;
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "2 months ago" -> ISO date. Returns null for anything else. */
export function parseRelativeDate(value?: string | null, now = Date.now()): string | null {
  const match = value?.trim().match(/^(\d+|an?|one)\s+(second|minute|hour|day|week|month|year)s?\s+ago$/i);
  if (!match) return null;
  const amount = /^\d+$/.test(match[1]) ? Number(match[1]) : 1;
  const unit = match[2].toLowerCase() as "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
  const ms = { second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 }[unit];
  return new Date(now - amount * ms).toISOString().slice(0, 10);
}

/** ₹22,990 / "₹40 delivery" / "22,990" -> 22990. Free or unpriced text -> null. */
export function parseAmount(value?: string | null): number | null {
  if (!value) return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (/^(free|no charge|n\/a|—|-)$/i.test(text)) return null;
  const match = text.replace(/,/g, "").match(/(?:₹|inr|rs\.?)\s*(\d+(?:\.\d+)?)/i)
    ?? text.replace(/,/g, "").match(/^(\d+(?:\.\d+)?)$/);
  return match ? Math.round(Number(match[1])) : null;
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ") || "standard";
}

/** Page token hidden inside a SerpApi google_product link. */
export function pageTokenFromLink(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const token = new URL(value).searchParams.get("page_token");
    return token && /^[A-Za-z0-9_-]{8,}$/.test(token) ? token : undefined;
  } catch {
    return undefined;
  }
}

const BRAND_STOPWORDS = new Set([
  "the", "refurbished", "renewed", "certified", "pre", "used", "new", "with", "for", "and", "pack",
]);

/** Falls back to the leading word of the title when Google omits `brand`. */
export function parseBrand(title: string, attributes: { name?: string; value?: string | null }[] = []): string {
  const declared = attributes.find(a => a?.name?.toLowerCase() === "brand")?.value?.trim();
  if (declared) return declared;
  for (const word of title.split(/\s+/)) {
    const clean = word.replace(/[^A-Za-z]/g, "");
    if (clean.length < 2) break;
    if (BRAND_STOPWORDS.has(clean.toLowerCase())) continue;
    if (word !== word[0].toUpperCase() + word.slice(1).toLowerCase()) continue;
    return clean;
  }
  return "";
}

export function categoryFor(title: string): Category {
  const text = title.toLowerCase();
  if (/headphone|earbud|earphone|airpod|soundbar|speaker|smartphone|iphone|galaxy|laptop|tablet|smartwatch|monitor|television|\btv\b|camera|router|console|keyboard|mouse|charger|power bank|ssd|graphic card/.test(text)) return "Electronics";
  if (/subscription|netflix|spotify|prime video|membership|pass\b/.test(text)) return "Subscriptions";
  if (/shirt|t-shirt|dress|saree|kurta|kurti|jeans|shoe|sneaker|sandal|jacket|hoodie|apparel|watch\b|bag\b/.test(text)) return "Fashion";
  if (/grocery|atta|rice\b|edible oil|snack|detergent|shampoo|masala|spice|soap\b/.test(text)) return "Groceries";
  if (/sofa|chair|table\b|bed\b|mattress|lamp|cookware|refrigerator|fridge|washing machine|air conditioner|air cooler|ceiling fan/.test(text)) return "Home";
  return "Other";
}

function stockState(details?: string[]): boolean | null {
  const text = details?.join(" ") ?? "";
  if (/out of stock|currently unavailable|sold out/i.test(text)) return false;
  if (/\bin stock\b/i.test(text)) return true;
  return null;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  return Math.round(sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base]);
}

/**
 * Google exposes no `typical_price` field today, so the range is derived from the
 * price-insights points (25th-75th percentile) once there are enough of them.
 */
export function typicalRangeFrom(prices: number[], explicit?: { low: number | null; high: number | null; typical: number | null }): { low: number; high: number } | null {
  if (explicit?.typical && explicit.typical > 0) return { low: Math.round(explicit.typical), high: Math.round(explicit.typical) };
  if (explicit?.low && explicit?.high && explicit.low > 0 && explicit.high > explicit.low)
    return { low: Math.round(explicit.low), high: Math.round(explicit.high) };
  if (prices.length < 4) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const low = quantile(sorted, 0.25);
  const high = quantile(sorted, 0.75);
  return low > 0 && high > low ? { low, high } : null;
}

export function mapProductDetails(raw: unknown, ctx: DetailsContext): LiveDetails | null {
  const parsed = envelope.safeParse(raw);
  if (!parsed.success) return null;
  const page = parsed.data.product_results;
  const title = page?.title?.trim();
  if (!title) return null;

  const attributes = (page!.product_attributes ?? []).flatMap(entry => {
    const item = attribute.safeParse(entry);
    return item.success && item.data.name ? [item.data] : [];
  });
  const brand = parseBrand(title, attributes);
  const image = page!.thumbnails?.find(value => typeof value === "string" && value.startsWith("http")) ?? ctx.thumbnail ?? "";
  const category = categoryFor(title);

  // Variants: Google returns one group per attribute ("Colour", "Capacity", …).
  const variants: Variant[] = [];
  const variantTokens: Record<string, string> = {};
  const tokenPill = new Map<string, string>(); // token → surviving pill id
  const seenTokens = new Set<string>();
  let selectedLabel: string | undefined;
  let selectedToken: string | undefined;
  for (const entry of page!.variants ?? []) {
    const group = variantGroup.safeParse(entry);
    if (!group.success) continue;
    for (const itemEntry of group.data.items ?? []) {
      const item = variantItem.safeParse(itemEntry);
      if (!item.success || !item.data.name) continue;
      const label = item.data.name.trim();
      const token = pageTokenFromLink(item.data.serpapi_google_product_link);
      // `selected` names the view this response describes; keep it even when the
      // pill itself is deduped away below (the survivor shares its token).
      if (item.data.selected) { selectedLabel = label; selectedToken = token; }
      // "Any Colour" and "Black" can share one view: one pill per distinct token.
      if (token) {
        if (seenTokens.has(token)) continue;
        seenTokens.add(token);
      }
      let id = slug(label);
      if (variants.some(v => v.id === id)) id = `${id}-${variants.length}`;
      variants.push({ id, label, attrs: group.data.title ? { [group.data.title]: label } : {}, mrp: 0 });
      if (token) { variantTokens[id] = token; tokenPill.set(token, id); }
    }
  }
  if (!variants.length) variants.push({ id: "standard", label: "All offers", attrs: {}, mrp: 0 });

  // Offers: the Google stores list for this exact variant.
  const offers: (StoreOffer & { netEffective: number })[] = [];
  const seenSellers = new Set<string>();
  const offerByName = new Map<string, StoreOffer>();
  for (const entry of page!.stores ?? []) {
    const row = storeRow.safeParse(entry);
    if (!row.success) continue;
    const seller = row.data.name?.trim();
    if (!seller) continue;
    const price = row.data.extracted_price ?? row.data.extracted_total ?? parseAmount(row.data.price);
    if (!price || price <= 0) continue;
    const key = seller.toLowerCase();
    if (seenSellers.has(key)) continue;
    seenSellers.add(key);
    const mrp = row.data.extracted_original_price ?? parseAmount(row.data.original_price) ?? null;
    const offer: StoreOffer = {
      store: mapStore(seller),
      seller,
      variantId: variants[0].id,
      price,
      comparisonPrice: mrp ?? undefined,
      mrp,
      deliveryFee: parseAmount(row.data.shipping) ?? 0,
      platformFee: 0,
      bankOffers: [],
      link: row.data.link ?? undefined,
      listingTitle: row.data.title?.trim() || seller,
      rating: row.data.rating ?? undefined,
      sellerRating: row.data.rating ?? null,
      ratingCount: row.data.reviews ?? 0,
      inStock: stockState(row.data.details_and_offers),
    };
    offers.push({ ...offer, netEffective: computeNetEffectivePrice(offer).netEffective });
    offerByName.set(key, offer);
  }
  offers.sort((a, b) => a.price - b.price);

  // Google regenerates pill tokens per response, so the requested token almost
  // never reappears: trust the response's own `selected` marker first.
  const selectedId =
    (selectedToken ? tokenPill.get(selectedToken) : undefined) ??
    (selectedLabel ? variants.find(v => v.label === selectedLabel)?.id : undefined) ??
    (ctx.pageToken ? variants.find(v => variantTokens[v.id] === ctx.pageToken)?.id : undefined) ??
    variants.find(v => /^any\b/i.test(v.label))?.id ??
    variants[0].id;
  const selected = variants.find(v => v.id === selectedId) ?? variants[0];
  for (const offer of offers) offer.variantId = selected.id;
  for (const variant of variants) variant.mrp = offers.find(o => o.mrp)?.mrp ?? 0;

  // Reviews: only a sample of Google's review list is returned.
  const reviews: Review[] = [];
  for (const [index, entry] of (page!.user_reviews ?? []).entries()) {
    const row = userReview.safeParse(entry);
    if (!row.success || row.data.rating == null) continue;
    const text = (row.data.text ?? row.data.title ?? "").trim();
    const reviewer = (row.data.user_name ?? row.data.source ?? "Google reviewer").trim();
    reviews.push({
      id: `review-${index}-${slug(reviewer).replace(/\s/g, "") || index}`,
      rating: row.data.rating,
      text,
      date: parseRelativeDate(row.data.date) ?? row.data.date?.trim() ?? "",
      verifiedPurchase: false,
      reviewer,
    });
  }

  // History: price_insights gives per-store dated points for this variant.
  const history: ListingSnapshot[] = [];
  const insightPrices: number[] = [];
  const parsedInsight = insight.safeParse(page!.price_insights);
  const explicitRange = parsedInsight.success
    ? { low: parsedInsight.data.lowest_price ?? null, high: parsedInsight.data.highest_price ?? null, typical: parsedInsight.data.typical_price ?? null }
    : undefined;
  if (parsedInsight.success) {
    for (const entry of parsedInsight.data.stores ?? []) {
      const store = insightStore.safeParse(entry);
      if (!store.success || !store.data.name) continue;
      const seller = store.data.name.trim().toLowerCase();
      const offer = offerByName.get(seller);
      for (const pointEntry of store.data.prices ?? []) {
        const point = insightPrice.safeParse(pointEntry);
        if (!point.success || !point.data.price || point.data.price <= 0) continue;
        const date = parseGoogleDate(point.data.date);
        if (!date) continue;
        insightPrices.push(point.data.price);
        history.push({
          variant_key: selected.id,
          store: mapStore(store.data.name),
          price: Math.round(point.data.price),
          effective_price: Math.round(point.data.price) + (offer?.deliveryFee ?? 0),
          comparison_price: offer?.mrp ?? null,
          mrp: offer?.mrp ?? null,
          in_stock: null,
          fetched_at: `${date}T12:00:00Z`,
        });
      }
    }
  }
  history.sort((a, b) => a.fetched_at.localeCompare(b.fetched_at));

  const product: Product = { id: ctx.id, title, brand, category, image, urlPatterns: [], variants };
  return {
    product,
    variantKey: selected.id,
    variantTokens,
    offers,
    reviews,
    rating: page!.rating ?? null,
    reviewCount: page!.reviews ?? 0,
    history,
    typicalRange: typicalRangeFrom(insightPrices, explicitRange),
  };
}
