import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { GET as cron } from "@/app/api/cron/snapshot/route";
import { GET as product } from "@/app/api/product/route";
import { featuredLive } from "@/config/featuredLive";
import { MemoryUsageTracker, QuotaReached } from "@/lib/providers/cache";
import { checkIp } from "@/lib/providers/rateLimit";
import { liveSeries } from "@/lib/pricing/liveHistory";
import type { ListingSnapshot } from "@/lib/providers/types";

beforeEach(()=>{
  for (const key of ["SUPABASE_URL","SUPABASE_SERVICE_KEY","UPSTASH_REDIS_REST_URL","UPSTASH_REDIS_REST_TOKEN","CRON_SECRET","LIVE_MONTHLY_BUDGET"]) vi.stubEnv(key,"");
  vi.stubEnv("SERPAPI_KEY","test-only");
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const cronRequest=(secret?:string)=>cron(new Request("http://localhost/api/cron/snapshot",{headers:secret ? {authorization:"Bearer "+secret} : {}}));
const lookup=(q:string,featured=false)=>product(new Request("http://localhost/api/product?"+new URLSearchParams({q,mode:"live",...(featured ? {featured:"1"} : {})})));

it("admits exactly 200 concurrent reservations and resets at the UTC month boundary",async()=>{
  const usage=new MemoryUsageTracker();
  const day=new Date("2026-12-31T23:59:59Z");
  const attempts=await Promise.allSettled(Array.from({length:250},()=>usage.recordSearch(day)));
  expect(attempts.filter(a=>a.status==="fulfilled")).toHaveLength(200);
  await expect(usage.recordSearch(day)).rejects.toBeInstanceOf(QuotaReached);
  await expect(usage.recordSearch(new Date("2027-01-01T00:00:00Z"))).resolves.toBeUndefined();
});
it("rejects cron without a configured and matching secret",async()=>{
  expect((await cronRequest()).status).toBe(401);
  vi.stubEnv("CRON_SECRET","test-cron");
  expect((await cronRequest()).status).toBe(401);
  expect((await cronRequest("other")).status).toBe(401);
});
it("stops cron at the cutoff, shares its cache, and labels demo fallback without additional searches",async()=>{
  vi.stubEnv("CRON_SECRET","test-cron"); vi.stubEnv("LIVE_MONTHLY_BUDGET","2");
  const fetcher=vi.fn(async()=>Response.json({shopping_results:[{title:featuredLive[0]+" Black",source:"Croma",extracted_price:35000,extracted_old_price:39000}]}));
  vi.stubGlobal("fetch",fetcher);
  expect((await lookup(featuredLive[0],true)).status).toBe(404);
  expect(fetcher).not.toHaveBeenCalled();
  expect(await (await cronRequest("test-cron")).json()).toMatchObject({refreshed:1,quotaReached:true});
  expect(await (await lookup(featuredLive[0],true)).json()).toMatchObject({cached:true,snapshots:[{variant_key:"128gb black",price:35000,comparison_price:39000,mrp:null}]});
  expect(await (await lookup(featuredLive[0])).json()).toMatchObject({source:"live",cached:true});
  expect(await (await lookup("unlisted instrument")).json()).toMatchObject({source:"demo",quotaReached:true,offers:expect.any(Array)});
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("uses the Supabase rate counter with only an HMAC and returns the retry time",async()=>{
  vi.stubEnv("SUPABASE_URL","https://example.supabase.co"); vi.stubEnv("SUPABASE_SERVICE_KEY","local-test");
  const end=Date.now()+3600000;
  const send=vi.fn(async(input:RequestInfo | URL,options?:RequestInit)=>{
    expect(String(input)).toContain("/rpc/limit_lookup");
    expect(JSON.parse(String(options?.body))).toEqual({p_hash:expect.stringMatching(/^[a-f0-9]{64}$/)});
    return Response.json(send.mock.calls.length>5 ? end : 0);
  });
  vi.stubGlobal("fetch",send);
  const headers=new Headers({"x-forwarded-for":"192.0.2.9"});
  for(let i=0;i<5;i++) await checkIp(headers);
  const response=await product(new Request("http://localhost/api/product?q=keyboard&mode=live",{headers}));
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBeTruthy();
  expect(await response.json()).toMatchObject({retryAt:new Date(end).toISOString()});
});
it("counts UTC observation days and leaves gaps between prices",()=>{
  const row:ListingSnapshot={variant_key:"black",store:"Croma",price:100,mrp:null,effective_price:110,in_stock:null,fetched_at:"2026-10-01T12:00:00Z"};
  const result=liveSeries([row,{...row,price:90},{...row,fetched_at:"2026-10-03T12:00:00Z"}]);
  expect(result.count).toBe(2); expect(result.series.map(p=>p.price)).toEqual([90,null,100]);
});
