import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as quotaRoute } from "@/app/api/quota/route";
import { searchLimit } from "@/lib/providers/cache";
import { lookup } from "@/lib/providers/lookup";
import { usageTracker } from "@/lib/providers/persistence";

/**
 * LIVE_MONTHLY_BUDGET=4 → searchLimit()=3 (the 80% guard). Tests run in order and
 * share this file's counters, so each one states the credits it starts from.
 */
const fixture = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8"));
function mockSerpApi() {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    return Response.json(url.searchParams.get("engine") === "google_product" ? fixture("live-product.json") : fixture("live-search.json"));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

beforeEach(() => {
  for (const key of ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "DATA_MODE"])
    vi.stubEnv(key, "");
  vi.stubEnv("SERPAPI_KEY", "test-only");
  vi.stubEnv("LIVE_MONTHLY_BUDGET", "4");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("reports the remaining live budget without exposing the key", async () => {
  // Runs first: no credits spent yet.
  expect(searchLimit()).toBe(3);
  const body = await (await quotaRoute()).json();
  expect(body).toMatchObject({ configured: true, limit: 3, used: 0, remaining: 3, month: expect.stringMatching(/^\d{4}-\d{2}$/) });
  expect(JSON.stringify(body)).not.toContain("test-only");
  vi.stubEnv("SERPAPI_KEY", "");
  expect(await (await quotaRoute()).json()).toMatchObject({ configured: false });
});

it("charges the search and the product page, and serves a repeat for free", async () => {
  // Starts at 0 credits used.
  const fetcher = mockSerpApi();
  const first = await lookup({ q: "Sony WH-1000XM5", mode: "live" });
  expect(first.details).toBeDefined();
  expect(fetcher).toHaveBeenCalledTimes(2); // one google_shopping search + one google_product page
  expect(await usageTracker().usage()).toMatchObject({ used: 2, limit: 3 });
  const repeat = await lookup({ q: "Sony WH-1000XM5", mode: "live" });
  expect(repeat.cached).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2); // cache hit costs zero credits
  expect(await usageTracker().usage()).toMatchObject({ used: 2, limit: 3 });
});

it("guards the product page at the budget and falls back once the search itself is out", async () => {
  // Starts at 2 of 3 credits used; 1 credit left.
  const fetcher = mockSerpApi();
  const second = await lookup({ q: "WH-1000XM5", mode: "live" });
  expect(second.offers.length).toBeGreaterThan(0);
  expect(second.details).toBeUndefined(); // search spent the last credit; the product page hit the guard first
  expect(fetcher).toHaveBeenCalledTimes(1); // search only — the guarded product page never fetched
  expect(await usageTracker().usage()).toMatchObject({ used: 3, limit: 3 });
  // Out of budget: the next search is refused before any network call and falls back to demo data.
  const third = await lookup({ q: "Sony WH-1000XM5 wireless", mode: "live" });
  expect(third).toMatchObject({ source: "demo", quotaReached: true, offers: expect.any(Array) });
  expect(fetcher).toHaveBeenCalledTimes(1); // the refused search never reached the network
  expect(await usageTracker().usage()).toMatchObject({ used: 3, limit: 3 });
});
