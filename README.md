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

1. Open Dashboard. Inspect the monthly KPIs, category donut, leak alerts, and amber return countdowns. Use **Last 3 months** for a broader spending breakdown.
2. Press **A**, load the Amazon sample, preview it, edit the order number, and save. Find that number in the feed and check the active-return count. Monthly Spend uses the receipt’s calendar month.
3. Save the Croma sample. Open Post-Guard’s warranty vault and find the LG monitor with its two-year warranty and serial number.
4. In Pre-Check, select the Galaxy S24 FE. The 128GB variant shows **Wait** and a red pre-sale hike. Select 256GB for **Buy Now** and a nine-day gap in its 180-day history.
5. Toggle **Include bank/UPI offers**. Compare the dashed chart line and effective prices by store. Choose **Set Target Price Alert**, save the target, and check the toast.
6. Select boAt Airdopes. Inspect the **Avoid** verdict and the credibility flags beneath the score.
7. In Post-Guard, use **Compare & Reorder** on the Sony price-drop alert. Return to Post-Guard and simulate a drop on a monitored item. Its alert appears and the bell count increases.
8. Open the bell and follow a refund, warranty, or price-drop notification to its section. Target-price hits link to a catalog variant and duplicate-purchase alerts link to Dashboard’s leak alerts.

**Ctrl/Cmd+K** focuses global search. **Esc** closes the active drawer or modal. **Reset demo data** restores the seeded vault and discards demo edits and newly added receipts.
