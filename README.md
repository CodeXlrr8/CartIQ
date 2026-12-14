# CartIQ

CartIQ is a local-first shopping assistant with a seeded Indian retail catalog. Compare prices before buying, then track orders, returns, refunds, and warranties in your browser.

## Setup

Use Node.js 22 LTS (22.12 or later in the 22.x series) or Node.js 24 LTS. From the project folder on Windows, run:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [localhost:3000](http://localhost:3000). The production build uses Next.js font loading and may need network access on its first run.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the development server |
| `npx.cmd tsc --noEmit` | Check TypeScript |
| `npm.cmd run lint` | Run ESLint |
| `npx.cmd vitest run` | Run unit tests once |
| `npm.cmd run build` | Build for production |
| `npm.cmd start` | Serve the production build |

## Architecture

The Next.js App Router serves Dashboard at `/`, Pre-Check at `/pre-check`, and Post-Guard at `/post-guard`. Components use Tailwind theme tokens and Recharts. The Zustand store in `lib/store.ts` persists structured orders, alerts, watches, and read notifications in local storage. Pasted receipt text stays in the editor until it closes.

`lib/seed` generates the demo catalog and dated histories. `lib/parser` extracts receipt fields and validates edits with Zod. Pricing, review credibility, spending, and post-purchase rules live in `lib/pricing`, `lib/credibility`, `lib/analytics`, and `lib/guard`. Bell items are derived from the same store data.

## Eight-step demo

1. Open Dashboard. Inspect **Last 30 days**, the category donut (default **Last 3 months**), leak alerts, and amber return countdowns.
2. Press **A**, load the Amazon sample, preview it, edit the order number, and save. Find that number in the feed and check the active-return count. The spend KPI includes purchases from today through 29 days ago.
3. Save the Croma sample. Open Post-Guard’s warranty vault and find the LG monitor with its two-year warranty and serial number.
4. In Pre-Check, select the Galaxy S24 FE. The 128GB variant shows **Wait** and a red pre-sale hike. Select 256GB for **Buy Now** and a nine-day gap in its 180-day history.
5. Toggle **Include bank/UPI offers**. Compare the dashed chart line and effective prices by store. Choose **Set Target Price Alert**, save the target, and check the toast.
6. Select boAt Airdopes. Inspect the **Avoid** verdict and the credibility flags beneath the score.
7. In Post-Guard, use **Compare & Reorder** on the Sony price-drop alert. Return to Post-Guard and simulate a drop on a monitored item. Its alert appears and the bell count increases.
8. Open the bell and follow a refund, warranty, or price-drop notification to its section. Target-price hits link to a catalog variant and duplicate-purchase alerts link to Dashboard’s leak alerts.

**Ctrl/Cmd+K** focuses global search. **Esc** closes the active drawer or modal. **Reset demo data** restores the seeded vault and discards demo edits and newly added receipts.


## Deploying Live Data on Vercel

1. Create a SerpApi account and copy the private API key from the account dashboard. Copy `.env.example` to `.env.local` for local development and set `SERPAPI_KEY`. Set `DATA_MODE=live` to start in Live mode or `demo` to start in Demo.
2. Create a Supabase Postgres project. Run `supabase/schema.sql` in its SQL Editor. From the project's Connect and API Keys settings copy the project URL and a server secret or service-role key into `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`. The schema enables row-level security and restricts the quota functions to the service role.
3. Optionally create an Upstash Redis database. Copy its REST URL and token to `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Without Redis, Supabase enforces the hourly limit.
4. Generate a random cron secret, for example with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. In Vercel project settings add `CRON_SECRET` and the other server variables above to Production. Set `LIVE_MONTHLY_BUDGET=250` for the free plan. Keep all keys server-side. Deploy or redeploy the Next.js project after changing environment variables.
5. Vercel schedules `/api/cron/snapshot` daily at 03:00 UTC and sends the bearer secret. The five queries in `config/featuredLive.ts` can use up to 155 searches in a 31-day month; the refresh records history only, and interactive visits open the product page on demand for one extra slot. The chips read the most recent cached report, including its timestamp, for up to 32 days. Until the first refresh they show an empty state.

Normal live search results expire after 24 hours. The cron reuses results collected on the same UTC day. Every outgoing SerpApi call — the shopping search and the product page it opens — reserves one slot atomically, including failed upstream attempts. Repeat lookups and variant switches come from the 24-hour cache and cost nothing. At 200 of 250 slots, cache hits still work, new interactive searches show labeled demo data and cron stops. The monthly counter rolls over at midnight UTC on the first of the month. Search and cron share a short cross-instance lease for duplicate misses.

Live Pre-Check reports render the same panels as demo products from real data: the banner (title, parsed brand, thumbnail, best price with struck-through MRP), variant pills (the active pill follows Google's own `selected` marker since pill tokens regenerate per response; each pill is one lazy, cached product-page call through `/api/product/variant`), store offers from Google's seller list with net effective prices, the sampled review list, and price-insights history merged with saved per-offer snapshots. Panels that have no data show a labeled empty state instead of a gap. A review sample below 20 reviews shows a **Review summary (sampled)** card instead of a 0–100 credibility score, and hike detection waits for seven priced days while the chart shows *Collecting history: N days*. Verdicts resting on thin data carry a **Limited data** tag and compare the price to the cross-store median and typical range. The sidebar footer reads the remaining monthly budget from `/api/quota` and refreshes after every lookup.

Interactive live lookups allow five requests per IP per hour. Featured chips and authenticated cron refreshes do not use that allowance. Only keyed hashes of addresses reach the rate-limit backend. HTTP 429 includes a retry timestamp and a `Retry-After` header.

Without Supabase credentials, cache, usage and history live in one process. On Vercel this cannot enforce a deployment-wide monthly budget. Configure Supabase before enabling public live searches. If a configured service fails, the server logs the failing stage and uses process-local state. During an outage the monthly and hourly limits apply per instance, and snapshots collected in memory can disappear on restart. Demo mode works independently.

Setup references: [Supabase API keys](https://supabase.com/docs/guides/api/api-keys), [Upstash rate limiting](https://upstash.com/docs/redis/sdks/ratelimit-ts/overview), [Vercel cron authentication](https://vercel.com/docs/cron-jobs/manage-cron-jobs).
