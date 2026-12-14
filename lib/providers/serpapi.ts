import "server-only";
import { z } from "zod";
import type { StoreOffer } from "@/lib/types";
import { LookupError, resolveProductUrl } from "@/lib/urlParse";
import { mapStore } from "./storeMap";
import type { OfferSearch, PriceProvider, ProductRef } from "./types";
import type { UsageTracker } from "./cache";

function words(title: string) {
  return title.toLowerCase().replace(/\b([a-z]{1,3})-?(?=\d{3,}[a-z]+\d)/g,"$1 ").replace(/(\d)\s+(gb|tb|ml|inch)\b/g,"$1$2")
    .match(/[a-z0-9]+/g)?.filter(w => !["the","and","with","in","of","by","for"].includes(w)) ?? [];
}

export function titleMatches(query: string, title: string) {
  const wanted = [...new Set(words(query))];
  const actual = new Set(words(title));
  if (!wanted.length) return false;
  const modifiers = ["case","cover","protector","charger","skin","tempered","replacement","strap","cable","adapter","refurbished","renewed","pro","max","ultra","plus","lite","fe"];
  if (modifiers.some(w=>actual.has(w) && !wanted.includes(w))) return false;
  if (wanted.some(w=>(/\d/.test(w) || modifiers.includes(w)) && !actual.has(w))) return false;
  const overlap = wanted.filter(w=>actual.has(w)).length;
  return overlap >= Math.ceil(wanted.length*0.7);
}

const listing = z.object({
  title:z.string(), source:z.string(), extracted_price:z.number().positive(),
  // Shopping results may include a struck-through comparison price.
  extracted_old_price:z.number().nullish(), price:z.string().optional(), product_link:z.string().optional(), link:z.string().optional(),
  rating:z.number().min(0).max(5).nullish(), reviews:z.number().nullish(), delivery:z.string().nullish(),
  // Offer view hand-off: the token that selects this exact product/variant.
  immersive_product_page_token:z.string().nullish(), product_id:z.union([z.string(),z.number()]).nullish(),
  thumbnail:z.string().nullish(),
});

function listingLink(value?: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (["https:","http:"].includes(url.protocol) && !url.username && !url.password &&
        !url.searchParams.has("api_key")) return url.href;
  } catch { /* A listing can be displayed without a link. */ }
}

const timeout = () => AbortSignal.timeout(6000);

/** One SerpApi request with the shared error mapping (messages are already user-facing). */
async function callSerpApi(endpoint: URL, signal: AbortSignal) {
  const response = await fetch(endpoint,{signal,cache:"no-store",redirect:"error"});
  if (!response.ok) {
    const detail=await response.json().catch(()=>null);
    const message=response.status===401 ? "Live shopping search authentication failed. Check the configured SerpApi key."
      : response.status===429 ? "Live shopping search is temporarily at capacity." : "Live shopping search is unavailable.";
    const error=new LookupError(message,response.status===429 ? 429 : 502);
    error.cause=new Error("SerpApi HTTP "+response.status+(typeof detail?.error==="string" ? " — "+detail.error : ""));
    throw error;
  }
  const body=await response.json().catch(()=>null);
  if (!body || typeof body!=="object") {
    const error=new LookupError("Live shopping search is unavailable.",502);
    error.cause=new Error("Unexpected SerpApi response format");
    throw error;
  }
  return body as Record<string, unknown>;
}

export class SerpApiProvider implements PriceProvider {
  resolve = resolveProductUrl;
  constructor(private key: string, private usage: UsageTracker) {}
  private endpoint(params: Record<string,string>) {
    const endpoint = new URL("https://serpapi.com/search.json");
    endpoint.search = new URLSearchParams({gl:"in",hl:"en",api_key:this.key,...params}).toString();
    return endpoint;
  }

  /** Google Shopping search: returns the matched offers plus the offer-view hand-off. */
  async getOffers(query:string, signal?:AbortSignal):Promise<OfferSearch> {
    const endpoint = this.endpoint({engine:"google_shopping",q:query});
    await this.usage.recordSearch(new Date());
    const body = await callSerpApi(endpoint,signal ?? timeout());
    const parsed = z.object({error:z.string().optional(),shopping_results:z.array(z.unknown()).optional()}).safeParse(body);
    if (!parsed.success || parsed.data.error) {
      const error=new LookupError("Live shopping search is unavailable.",502);
      error.cause=new Error(parsed.success ? parsed.data.error : "Unexpected SerpApi response format");
      throw error;
    }
    const offers: StoreOffer[] = [];
    let ref: ProductRef | undefined;
    for (const raw of parsed.data.shopping_results ?? []) {
      const item = listing.safeParse(raw);
      if (!item.success) continue;
      const row = item.data;
      if (row.price && /[$€£]|USD|EUR|GBP/i.test(row.price)) continue;
      const link = listingLink(row.link) ?? listingLink(row.product_link);
      const idMatch = /^[a-z0-9]{8,20}$/i.test(query) && /\d/.test(query) && link?.toLowerCase().includes(query.toLowerCase());
      if (!idMatch && !titleMatches(query,row.title)) continue;
      const shipping = row.delivery?.match(/^(?:delivery\s*[:·-]?\s*)?(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d+)?)(?:\s+(?:delivery|shipping))?$/i);
      // The first accepted result decides which product page we can open next.
      ref ??= {
        pageToken: row.immersive_product_page_token ?? undefined,
        productId: row.product_id == null ? undefined : String(row.product_id),
        thumbnail: row.thumbnail ?? undefined,
      };
      offers.push({
        store:mapStore(row.source),
        seller:row.source, link, listingTitle:row.title, variantId:"listing",
        price:row.extracted_price, comparisonPrice:row.extracted_old_price ?? undefined, mrp:null, inStock:null, deliveryFee:shipping ? Number(shipping[1].replaceAll(",","")) : 0,
        platformFee:0, bankOffers:[], sellerRating:null, rating:row.rating ?? undefined, ratingCount:row.reviews ?? 0,
      });
    }
    return {offers:offers.sort((a,b)=>a.price-b.price),ref};
  }

  /**
   * Product details for one offer view (banner, variants, stores, reviews and
   * price insights). A `page_token` search always returns the offer view.
   */
  async getProductDetails(ref: ProductRef, signal?:AbortSignal):Promise<unknown> {
    if (!ref.pageToken && !ref.productId) {
      const error=new LookupError("This listing has no product page to open.",404);
      throw error;
    }
    const endpoint = this.endpoint({engine:"google_product",...(ref.pageToken ? {page_token:ref.pageToken} : {product_id:ref.productId!})});
    await this.usage.recordSearch(new Date());
    const body = await callSerpApi(endpoint,signal ?? timeout());
    if (typeof body.error==="string") {
      const error=new LookupError("Live product details are unavailable for this listing.",502);
      error.cause=new Error(body.error);
      throw error;
    }
    return body;
  }
}
