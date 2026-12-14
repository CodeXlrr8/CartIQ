import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/product/route";
import { MemoryCache } from "@/lib/providers/cache";
import { titleMatches } from "@/lib/providers/serpapi";

let address=0;
beforeEach(()=>{
  for (const key of ["SUPABASE_URL","SUPABASE_SERVICE_KEY","UPSTASH_REDIS_REST_URL","UPSTASH_REDIS_REST_TOKEN","LIVE_MONTHLY_BUDGET"]) vi.stubEnv(key,"");
  address++;
});
const request = (params:Record<string,string>)=>GET(new Request("http://localhost/api/product?"+new URLSearchParams(params),{headers:{"x-forwarded-for":"192.0.2."+address}}));
afterEach(()=>{vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers();});

it("uses demo when the key is missing or Demo is selected",async()=>{
  const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);vi.stubEnv("DATA_MODE","live");vi.stubEnv("SERPAPI_KEY","");
  const response=await request({mode:"live",url:"https://www.amazon.in/dp/B09XS7JWHH"});
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({source:"demo",product:{productId:"prod-sony-xm5"},offers:expect.any(Array)});
  vi.stubEnv("SERPAPI_KEY","test-only");
  expect(await (await request({mode:"demo",q:"Samsung Galaxy S24 FE 256GB"})).json()).toMatchObject({source:"demo",offers:[...Array(4)].map(()=>expect.objectContaining({variantId:"s24fe-256-blue"}))});
  expect(fetcher).not.toHaveBeenCalled();
});
it("shares equivalent concurrent searches, filters models/accessories and prices reported fees",async()=>{
  vi.stubEnv("DATA_MODE","live");vi.stubEnv("SERPAPI_KEY","test-only");
  const fetcher=vi.fn(async(url:URL)=>{
    expect(url.origin).toBe("https://serpapi.com");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({engine:"google_shopping",gl:"in",hl:"en",api_key:"test-only"});
    return Response.json({shopping_results:[
      {title:"Samsung Galaxy S24 FE 128 GB Black",source:"Retailer X",price:"₹40,000",extracted_price:40000,delivery:"₹49 delivery",rating:4.5,product_link:"https://www.google.com/shopping/product/123"},
      {title:"Case for Samsung Galaxy S24 FE 128GB",source:"X",extracted_price:500},
      {title:"Samsung Galaxy S24 FE 256GB",source:"Y",extracted_price:45000},
    ]});
  });vi.stubGlobal("fetch",fetcher);
  const [a,b]=await Promise.all([request({q:"Samsung Galaxy S24 FE 128GB"}),request({q:"samsung  galaxy s24 fe 128gb"})]);
  const first=await a.json(), second=await b.json();
  expect([first.cached,second.cached].sort()).toEqual([false,true]);
  expect(first.offers).toHaveLength(1);
  expect(first).toMatchObject({source:"live",offers:[{seller:"Retailer X",netEffective:40049,rating:4.5}]});
  const again=await (await request({url:"https://www.amazon.in/Samsung-Galaxy-S24-FE-128GB/dp/B0DF6S24FE?tag=ad"})).json();
  expect(again).toMatchObject({cached:true,fetchedAt:first.fetchedAt});
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(first)).not.toContain("test-only");
});
it("caches empty matches and returns sanitized upstream errors",async()=>{
  vi.stubEnv("SERPAPI_KEY","test-only");
  const fetcher=vi.fn().mockResolvedValueOnce(Response.json({shopping_results:[]})).mockResolvedValueOnce(Response.json({error:"test-only"},{status:429}));
  vi.stubGlobal("fetch",fetcher);
  await request({mode:"live",q:"Unlisted keyboard"});
  expect(await (await request({mode:"live",q:"Unlisted keyboard"})).json()).toMatchObject({offers:[],cached:true});
  const response=await request({mode:"live",q:"Another keyboard"});
  expect(response.status).toBe(429);expect(await response.text()).not.toContain("test-only");
});
it("rejects invalid requests before making calls",async()=>{
  vi.stubEnv("SERPAPI_KEY","test-only");const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
  for(const params of [{},{url:"https://example.org/item"},{q:"x"},{q:"one",url:"https://a.co/share"},{mode:"invalid",q:"watch"}] as Record<string,string>[])
    expect((await request(params)).status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
it("expires cached entries at 24 hours",async()=>{
  vi.useFakeTimers();
  const cache=new MemoryCache<string>(); await cache.set("a","value",86400000);
  vi.advanceTimersByTime(86400000-1);expect(await cache.get("a")).toBe("value");
  vi.advanceTimersByTime(1);expect(await cache.get("a")).toBeUndefined();
});
it("shares a search between a hyphenated model and its retailer slug",async()=>{
  vi.stubEnv("SERPAPI_KEY","test-only");
  const fetcher=vi.fn(async()=>Response.json({shopping_results:[
    {title:"Sony WH-1000XM5 Black",source:"Croma",extracted_price:22990},
  ]})); vi.stubGlobal("fetch",fetcher);
  const first=await (await request({mode:"live",q:"Sony WH-1000XM5"})).json();
  const second=await (await request({mode:"live",url:"https://www.amazon.in/Sony-WH-1000XM5/dp/B09XS7JWHH"})).json();
  expect(first.offers).toHaveLength(1); expect(second.cached).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(titleMatches("Sony WH 1000XM5","Sony WH-1000XM5 Black")).toBe(true);
});

it("rejects adjacent models",()=>{
  expect(titleMatches("Apple iPhone 15","Apple iPhone 15 Pro Max")).toBe(false);
  expect(titleMatches("Sony WH-1000XM5","Sony WH-1000XM4 wireless headphones")).toBe(false);
});

it("keeps live offers and a cache hit when the persistence and rate services fail",async()=>{
  vi.stubEnv("SUPABASE_URL","https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_KEY","service-test-secret");
  vi.stubEnv("UPSTASH_REDIS_REST_URL","invalid-url");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN","redis-test-secret");
  vi.stubEnv("SERPAPI_KEY","search-test-secret");
  const logs=vi.spyOn(console,"error").mockImplementation(()=>{});
  let searches=0;
  vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo | URL)=>{
    if (String(input).startsWith("https://serpapi.com/")) {
      searches++;
      return Response.json({shopping_results:[{title:"Sony WH-1000XM6 Black",source:"Croma",extracted_price:40000}]});
    }
    return Response.json({code:"PGRST202",message:"Storage failure service-test-secret"},{status:400});
  }));
  try {
    const params={q:"Sony WH-1000XM6",mode:"live"};
    const first=await request(params);
    expect(await first.json()).toMatchObject({source:"live",cached:false,offers:[{price:40000}],snapshots:[{price:40000}]});
    expect(await (await request(params)).json()).toMatchObject({cached:true});
    expect(searches).toBe(1);
    const output=JSON.stringify(logs.mock.calls);
    for (const stage of ["cache","usage tracker","rate limiter","snapshot save","snapshot read"]) expect(output).toContain(stage);
    expect(output).toContain("PGRST202"); expect(output).not.toMatch(/(?:service|search|redis)-test-secret/);
  } finally { logs.mockRestore(); }
});

it("identifies rejected provider credentials and keeps upstream secrets out of the response and log",async()=>{
  vi.stubEnv("SERPAPI_KEY","search-test-secret");
  const logs=vi.spyOn(console,"error").mockImplementation(()=>{});
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({error:"Invalid API key search-test-secret"},{status:401})));
  try {
    const response=await request({q:"Another wireless headset",mode:"live"});
    const body=await response.text();
    expect(response.status).toBe(502);
    expect(body).toContain("authentication failed");
    const output=JSON.stringify(logs.mock.calls);
    expect(output).toContain("provider"); expect(output).toContain("SerpApi HTTP 401");
    expect(output+body).not.toContain("search-test-secret");
  } finally { logs.mockRestore(); }
});
