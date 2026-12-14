import "server-only";
import { createHash } from "node:crypto";
import { featuredLive } from "@/config/featuredLive";
import { computeNetEffectivePrice } from "@/lib/pricing/netEffective";
import { variantLabel } from "@/lib/pricing/liveHistory";
import { LookupError, supportedUrl, type ResolvedProduct } from "@/lib/urlParse";
import { MemoryCache, QuotaReached } from "./cache";
import { mapProductDetails, type DetailsContext } from "./liveMap";
import { cacheFor, database, readHistory, saveHistory, usageTracker } from "./persistence";
import { checkIp } from "./rateLimit";
import { logFailure } from "./diagnostics";
import { DemoProvider } from "./demo";
import { SerpApiProvider } from "./serpapi";
import type { DataMode, LiveDetails, ListingSnapshot, PriceProvider, ProductRef, ProductResult } from "./types";
import type { StoreOffer } from "@/lib/types";

const ttl = 86400000;
type Snapshot = Pick<ProductResult,"offers"|"fetchedAt"> & {
  ref?: ProductRef;
  details?: LiveDetails;
  /** Set only when the product page was fetched but could not be mapped: do not retry within the TTL. */
  detailsFailed?: boolean;
};
const liveSearches = cacheFor<Snapshot>("search:");
const demoSearches = new MemoryCache<Snapshot>();
const liveResolutions = cacheFor<ResolvedProduct>("url:");
const demoResolutions = new MemoryCache<ResolvedProduct>();
const pending = new Map<string,Promise<Snapshot>>();
const demo = new DemoProvider();

function searchKey(query: string) {
  return query.normalize("NFKC").toLowerCase().replace(/[-_\s]+/g," ").trim();
}


type Options = {featured?:boolean; cron?:boolean; headers?:Headers};
export async function lookup({url,q,mode}:{url?:string;q?:string;mode?:DataMode},flags:Options={}):Promise<ProductResult> {
    const preferred = mode ?? (process.env.DATA_MODE==="live" ? "live" : "demo");
    const key = process.env.SERPAPI_KEY?.trim();
    const source = preferred==="live" && key ? "live" : "demo";
    const provider: PriceProvider = source==="live" ? new SerpApiProvider(key!,usageTracker()) : demo;
    const signal = AbortSignal.timeout(6000);
    let query = q?.replace(/\s+/g," ") ?? "";
    // URL-shaped input must always go through the domain checks, including in ?q=.
    if (query && /^(?:[\w+.-]+:|www\.|\/\/)|^[\w.-]+\.[a-z]{2,}\//i.test(query))
      throw new LookupError("Paste the link in the URL field, or enter a product title.");
    if (flags.featured && (!featuredLive.includes(query) || source!=="live")) throw new LookupError("Featured live prices are unavailable.",404);
    const resolutions = source==="live" ? liveResolutions : demoResolutions;
    let product: ResolvedProduct;
    if (url!==undefined) {
      const clean = supportedUrl(url);
      clean.hash = "";
      let resolved = await resolutions.get(clean.href);
      if (!resolved) {
        resolved = await provider.resolve(clean.href,signal);
        await resolutions.set(clean.href,resolved,ttl);
      }
      product = resolved;
      query = source==="demo" ? resolved.productId+" "+resolved.title : resolved.title || resolved.productId;
    } else {
      product = {store:"Other",title:query,slug:"",productId:"search-"+createHash("sha256").update(searchKey(query)).digest("hex").slice(0,20)};
    }
    if (source==="demo") {
      const match = demo.match(query);
      product = {...product,title:match.product.title,productId:match.product.id};
      query = match.product.title+" "+match.variant.label;
    }
    if (!query || query.length>300) throw new LookupError("Please search using a shorter product title.");

    const id = source+":"+searchKey(query);
    const cache = source==="live" ? liveSearches : demoSearches;
    if (source==="live" && flags.headers && !flags.featured) await checkIp(flags.headers);
    const saved = await cache.get(id);
    const fresh = (entry:Snapshot) => flags.featured || (Date.now()-Date.parse(entry.fetchedAt)<ttl &&
      (!flags.cron || entry.fetchedAt.slice(0,10)===new Date().toISOString().slice(0,10)));
    const snapshotTtl = () => source==="live" && featuredLive.some(q=>searchKey(q)===searchKey(query)) ? 32*ttl : ttl;
    const liveProductId = "live:"+product.store+":"+product.productId;
    const detailsContext = (ref: ProductRef): DetailsContext =>
      ({id:liveProductId,pageToken:ref.pageToken,thumbnail:ref.thumbnail});
    const rows = snapshotRows(query);
    // Both calls are counted by the usage tracker: this one, and the product page below.
    const fetchSnapshot = async ():Promise<Snapshot> => {
      if (source==="live") {
        let claimed:boolean | undefined;
        try {
          const db=database();
          if (db) {
            const {data,error}=await db.rpc("claim_lookup",{p_key:id});
            if (error) throw error;
            claimed=data===true;
          }
        } catch (error) { logFailure("cache",error); }
        if (claimed!==undefined) {
          const recent=await cache.get(id);
          if (recent && fresh(recent)) return recent;
          if (!claimed) throw new LookupError("This product is being refreshed. Try again shortly.",503);
        }
      }
      const search = await provider.getOffers(query);
      const searchOffers = search.offers.map(o=>({...o,netEffective:computeNetEffectivePrice(o).netEffective}));
      let details: LiveDetails | undefined, detailsFailed: boolean | undefined;
      if (search.ref) {
        // The daily cron refreshes history only; product pages are paid for on demand.
        const outcome = await openProductPage(provider,search.ref,detailsContext(search.ref),flags.cron);
        details = outcome.details;
        detailsFailed = outcome.failed || undefined;
      }
      const fetchedAt=new Date().toISOString();
      const offers = details?.offers ?? searchOffers;
      if (source==="live") await saveHistory(id,product,rows(offers,fetchedAt,details?.variantKey));
      const snapshot:Snapshot = {offers,fetchedAt,ref:search.ref,details,detailsFailed};
      await cache.set(id,snapshot,snapshotTtl());
      return snapshot;
    };
    let snapshot=saved, cached=true;
    if (!snapshot || !fresh(snapshot)) {
      if (flags.featured) throw new LookupError("Featured prices have not been collected yet. Check back after the daily refresh.",404);
      const waiting=pending.get(id);
      if (waiting) {
        try { snapshot=await waiting; } catch (error) { return quotaFallback(error,query,flags); }
      } else {
        const job=fetchSnapshot();
        pending.set(id,job);
        try { snapshot=await job; cached=false; }
        catch (error) { return quotaFallback(error,query,flags); }
        finally { pending.delete(id); }
      }
    } else if (source==="live" && !snapshot.details && !snapshot.detailsFailed && snapshot.ref) {
      // A snapshot without a product page (cron refresh or an earlier failure) opens it now.
      const ref = snapshot.ref;
      const detailsKey = id+"#details";
      const waiting = pending.get(detailsKey);
      if (waiting) snapshot = await waiting;
      else {
        const job = openDetailsFor(provider,snapshot,detailsContext(ref),product,id,cache,snapshotTtl,rows);
        pending.set(detailsKey,job);
        try { snapshot = await job; } finally { pending.delete(detailsKey); }
      }
    }
    const snapshots = source==="live" ? await readHistory(id) : undefined;
    const details = snapshot.details ? {...snapshot.details,history:[...snapshot.details.history,...(snapshots ?? [])]} : undefined;
    if (source==="live") product={...product,title:product.title || details?.product.title || snapshot.offers[0]?.listingTitle || query,productId:liveProductId};
    return {source,product,offers:snapshot.offers,fetchedAt:snapshot.fetchedAt,cached,
      ...(snapshots ? {snapshots} : {}),...(details ? {details} : {})};
}

type DetailsOutcome = {details?:LiveDetails; failed?:boolean};
/** Counts one product-details call against the tracker, then maps it. Only the budget guard escapes. */
async function openProductPage(provider:PriceProvider,ref:ProductRef,ctx:DetailsContext,cron?:boolean):Promise<DetailsOutcome> {
  if (!provider.getProductDetails || cron) return {};
  if (!ref.pageToken && !ref.productId) return {failed:true};
  try {
    const details = mapProductDetails(await provider.getProductDetails(ref),ctx);
    return details ? {details} : {failed:true};
  } catch (error) {
    // Over budget: no credit was spent, so the page can be opened on a later visit.
    if (error instanceof QuotaReached) return {};
    logFailure("details",error);
    return {};
  }
}
type RowBuilder = (offers:(StoreOffer & {netEffective:number})[],fetchedAt:string,variantKey?:string)=>ListingSnapshot[];
function snapshotRows(query:string):RowBuilder {
  return (offers,fetchedAt,variantKey) => offers.map(o=>({
    variant_key:variantKey ?? variantLabel(o.listingTitle || query),store:o.store,price:o.price,effective_price:o.netEffective,
    comparison_price:o.comparisonPrice ?? null,mrp:o.mrp,in_stock:o.inStock,fetched_at:fetchedAt,
  }));
}
/** Opens the product page for an already-cached search and stores it with the snapshot. */
async function openDetailsFor(
  provider:PriceProvider,snapshot:Snapshot,ctx:DetailsContext,product:ResolvedProduct,id:string,
  cache:typeof liveSearches,ttlOf:()=>number,rows:RowBuilder
):Promise<Snapshot> {
  const outcome = await openProductPage(provider,snapshot.ref!,ctx);
  if (outcome.details) {
    const fetchedAt = new Date().toISOString();
    await saveHistory(id,product,rows(outcome.details.offers,fetchedAt,outcome.details.variantKey));
    const next:Snapshot = {...snapshot,details:outcome.details,offers:outcome.details.offers};
    await cache.set(id,next,ttlOf());
    return next;
  }
  if (outcome.failed) {
    const next:Snapshot = {...snapshot,detailsFailed:true};
    await cache.set(id,next,ttlOf());
    return next;
  }
  return snapshot;
}
async function quotaFallback(error:unknown,query:string,flags:Options):Promise<ProductResult> {
  if (!(error instanceof QuotaReached) || flags.cron) throw error;
  let title=query;
  try { demo.match(title); } catch { title="Sony WH-1000XM5"; }
  return {...await lookup({q:title,mode:"demo"}),quotaReached:true};
}
