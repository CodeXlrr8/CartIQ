import { resolveCatalogQuery } from "@/lib/pricing/catalog";
import { SEED_PRODUCTS, generateSeedPriceHistory, generateSeedStoreOffers } from "@/lib/seed";
import { LookupError, resolveProductUrl } from "@/lib/urlParse";
import type { OfferSearch, PriceProvider } from "./types";

export class DemoProvider implements PriceProvider {
  private offers?: ReturnType<typeof generateSeedStoreOffers>;
  resolve = resolveProductUrl;
  match(query: string) {
    const {product,variant} = resolveCatalogQuery(query,SEED_PRODUCTS);
    if (!product || !variant) throw new LookupError("Not in demo catalog. Try a demo product.",404);
    return {product,variant};
  }
  async getOffers(query: string): Promise<OfferSearch> {
    const {product,variant} = this.match(query);
    this.offers ??= generateSeedStoreOffers(generateSeedPriceHistory());
    return {offers:this.offers[product.id].filter(o=>o.variantId===variant.id)};
  }
}
