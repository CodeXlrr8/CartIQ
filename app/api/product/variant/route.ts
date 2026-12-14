import { createHash } from "node:crypto";
import { z } from "zod";
import { QuotaReached } from "@/lib/providers/cache";
import { diagnostic } from "@/lib/providers/diagnostics";
import { mapProductDetails } from "@/lib/providers/liveMap";
import { cacheFor, readHistory, saveHistory, usageTracker } from "@/lib/providers/persistence";
import { checkIp } from "@/lib/providers/rateLimit";
import { SerpApiProvider } from "@/lib/providers/serpapi";
import type { LiveDetails, ProductResult } from "@/lib/providers/types";
import { LookupError } from "@/lib/urlParse";

export const runtime = "nodejs";
const ttl = 86400000;
const input = z.object({
  token: z.string().min(8).max(8192).regex(/^[A-Za-z0-9_-]+$/),
  product: z.string().min(1).max(160).optional(),
}).strict();

type Cached = { details: LiveDetails; fetchedAt: string };
const variantPages = cacheFor<Cached>("variant:");
const pending = new Map<string, Promise<Cached>>();

function respond(id: string, entry: Cached, cached: boolean, snapshots?: ProductResult["snapshots"]) {
  const result: ProductResult = {
    source: "live",
    product: { store: "Other", productId: id, title: entry.details.product.title, slug: "" },
    offers: entry.details.offers,
    details: entry.details,
    fetchedAt: entry.fetchedAt,
    cached,
    ...(snapshots ? { snapshots } : {}),
  };
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

/**
 * Lazily opens one variant of a live product. The token comes from the pills of an
 * already-loaded product, so this is a single counted product-details call.
 */
export async function GET(request: Request) {
  try {
    const parsed = input.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!parsed.success) throw new LookupError("That variant link is not valid.");
    const key = process.env.SERPAPI_KEY?.trim();
    if (!key) throw new LookupError("Live search is unconfigured.", 404);
    await checkIp(request.headers);
    const token = parsed.data.token;
    const id = parsed.data.product ?? "live:variant:" + createHash("sha256").update(token).digest("hex").slice(0, 20);
    const cacheKey = id + "|" + token;
    const waiting = pending.get(cacheKey);
    if (waiting) return respond(id, await waiting, true, await readHistory(id));
    const saved = await variantPages.get(cacheKey);
    if (saved) return respond(id, saved, true, await readHistory(id));

    const job = (async (): Promise<Cached> => {
      const provider = new SerpApiProvider(key, usageTracker());
      const raw = await provider.getProductDetails({ pageToken: token });
      const details = mapProductDetails(raw, { id, pageToken: token });
      if (!details) throw new LookupError("Product details are unavailable for this variant.", 502);
      const fetchedAt = new Date().toISOString();
      await saveHistory(id, { store: "Other", productId: id, title: details.product.title, slug: "" }, details.offers.map(offer => ({
        variant_key: details.variantKey, store: offer.store, price: offer.price, effective_price: offer.netEffective,
        comparison_price: offer.comparisonPrice ?? null, mrp: offer.mrp, in_stock: offer.inStock, fetched_at: fetchedAt,
      })));
      const entry: Cached = { details, fetchedAt };
      await variantPages.set(cacheKey, entry, ttl);
      return entry;
    })();
    pending.set(cacheKey, job);
    try {
      const entry = await job;
      return respond(id, entry, false, await readHistory(id));
    } finally {
      pending.delete(cacheKey);
    }
  } catch (e) {
    if (e instanceof QuotaReached) {
      return Response.json({ error: "The live budget is used up for this month. Try again next month or switch to Demo." },
        { status: 429, headers: { "Cache-Control": "no-store" } });
    }
    const timeout = e instanceof Error && ["TimeoutError", "AbortError"].includes(e.name);
    const status = e instanceof LookupError ? e.status : timeout ? 504 : 502;
    const error = e instanceof LookupError ? e.message : timeout ? "The variant lookup timed out. Try again." : "Could not load this variant.";
    if (status >= 500) console.error("CartIQ live variant", diagnostic("provider", e));
    return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
