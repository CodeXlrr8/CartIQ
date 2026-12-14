import "server-only";
import { logFailure } from "./diagnostics";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MemoryCache, MemoryUsageTracker, QuotaReached, searchLimit, type Cache, type UsageTracker } from "./cache";
import type { ListingSnapshot } from "./types";
import type { ResolvedProduct } from "../urlParse";

let client: SupabaseClient | undefined;
export function database() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return undefined;
  return client ??= createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}

export class SupabaseCache<T> implements Cache<T> {
  constructor(private db:SupabaseClient, private prefix:string) {}
  async get(key:string):Promise<T | undefined> {
    const {data,error} = await this.db.from("cache").select("value").eq("key",this.prefix+key)
      .gt("expires_at",new Date().toISOString()).maybeSingle();
    if (error) throw error;
    return data?.value;
  }
  async set(key:string,value:T,ttl:number) {
    const {error} = await this.db.from("cache").upsert({key:this.prefix+key,value,expires_at:new Date(Date.now()+ttl).toISOString()});
    if (error) throw error;
  }
}
export function cacheFor<T>(prefix:string):Cache<T> {
  const memory = new MemoryCache<T>();
  return {
    async get(key) {
      try {
        const db=database();
        if (db) {
          const saved=await new SupabaseCache<T>(db,prefix).get(key);
          if (saved!==undefined) return saved;
        }
      } catch (error) { logFailure("cache",error); }
      return memory.get(key);
    },
    async set(key,value,ttl) {
      await memory.set(key,value,ttl);
      try {
        const db=database();
        if (db) await new SupabaseCache<T>(db,prefix).set(key,value,ttl);
      } catch (error) { logFailure("cache",error); }
    },
  };
}
export class SupabaseUsageTracker implements UsageTracker {
  constructor(private db:SupabaseClient) {}
  async recordSearch(at:Date) {
    const {data,error} = await this.db.rpc("reserve_search",{p_month:at.toISOString().slice(0,7),p_limit:searchLimit()});
    if (error) throw error;
    if (data !== true) throw new QuotaReached();
  }
}
const memoryUsage = new MemoryUsageTracker();
let exhaustedMonth = "";
export function usageTracker() {
  return {
    async recordSearch(at:Date) {
      const month=at.toISOString().slice(0,7);
      if (exhaustedMonth===month) throw new QuotaReached();
      await memoryUsage.recordSearch(at);
      try {
        const db=database();
        if (db) await new SupabaseUsageTracker(db).recordSearch(at);
      } catch (error) {
        if (error instanceof QuotaReached) { exhaustedMonth=month; throw error; }
        logFailure("usage tracker",error);
      }
    },
    // The Supabase counter is shared across instances, so it wins when available.
    async usage(at = new Date()) {
      const local = await memoryUsage.usage(at);
      try {
        const db=database();
        if (!db) return local;
        const {data,error} = await db.from("usage").select("count").eq("month",local.month).maybeSingle();
        if (error) throw error;
        return {...local,used:Math.max(local.used,data?.count ?? 0)};
      } catch (error) {
        logFailure("usage tracker",error);
        return local;
      }
    },
  };
}

const memoryHistory = new Map<string,ListingSnapshot[]>();
export async function saveHistory(id:string,product:ResolvedProduct,rows:ListingSnapshot[]) {
  memoryHistory.set(id,[...(memoryHistory.get(id) ?? []),...rows]);
  try { await persistRows(id,product,rows); }
  catch (error) { logFailure("snapshot save",error); }
}
async function persistRows(id:string,product:ResolvedProduct,rows:ListingSnapshot[]) {
  const db=database();
  if (!db) return;
  const {error} = await db.from("products").upsert({id,product_key:id,store:product.store,title:product.title,slug:product.slug});
  if (error) throw error;
  if (rows.length) {
    const {error} = await db.from("snapshots").insert(rows.map(row=>({...row,product_id:id})));
    if (error) throw error;
  }
}
export async function readHistory(id:string):Promise<ListingSnapshot[]> {
  const local=memoryHistory.get(id) ?? [];
  try {
    const db=database();
    if (!db) return local;
    const stored=await loadRows(db,id);
    const times=new Set(stored.map(row=>Date.parse(row.fetched_at)));
    return [...stored,...local.filter(row=>!times.has(Date.parse(row.fetched_at)))].sort((a,b)=>Date.parse(a.fetched_at)-Date.parse(b.fetched_at));
  } catch (error) { logFailure("snapshot read",error); return local; }
}
async function loadRows(db:SupabaseClient,id:string) {
  const rows:ListingSnapshot[] = [];
  for (let offset=0;;offset+=500) {
    const {data,error} = await db.from("snapshots")
      .select("variant_key,store,price,effective_price,comparison_price,mrp,in_stock,fetched_at")
      .eq("product_id",id).order("fetched_at").order("id").range(offset,offset+499);
    if (error) throw error;
    rows.push(...data);
    if (data.length<500) return rows;
  }
}
