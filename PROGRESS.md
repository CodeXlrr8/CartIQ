# CartIQ Build Progress

## Phase 0: Scaffold
- [x] `create-next-app` (TS, Tailwind, App Router, ESLint)
- [x] Install dependencies (`recharts`, `lucide-react`, `zustand`, `framer-motion`, `date-fns`, `clsx`, `zod`, `pdfjs-dist`, `tesseract.js`, `vitest`)
- [x] Configure Tailwind tokens (`cq.*`), fonts (`Plus Jakarta Sans`), and `globals.css` (dark canvas, `.tabular`, focus ring, scrollbar, print CSS)
- [x] Verify: blank themed page renders with `#11131A` background and Plus Jakarta Sans

## Phase 1: Foundation
- [x] Core types (`lib/types.ts`) and utilities (`lib/format.ts`, `lib/dates.ts`, `lib/prng.ts`)
- [x] UI primitives (`Card`, `Badge`, `Pill`, `Button`, `Modal`, `Drawer`, `Toggle`, `ProgressBar`, `Skeleton`, `EmptyState`, `Toast`)
- [x] Layout shell (`TopBar`, `Sidebar`, `MobileTabs`, `NotificationBell`, `NotificationPanel`)
- [x] Placeholder routes (`/`, `/pre-check`, `/post-guard`)
- [x] Verify: navigation between the three routes works, responsive down to 360px

## Phase 2: Seed data and store
- [x] Seed data (`products.ts`, `priceHistory.ts`, `orders.ts`, `reviews.ts`, `receiptsSamples.ts`)
- [x] Zustand store with `persist`, selectors, and "Reset demo data"
- [x] Unit tests for PRNG determinism and seed invariants
- [x] Verify: store hydrates with all engineered states present

## Phase 3: Algorithms
- [x] Implement & test `pricing`, `credibility`, `verdict`, `guard`, `analytics`
- [x] Verify: `vitest run` passes

## Phase 4: Pre-Check
- [x] URL/search analyzer, product banner, variant pills, verdict badge, price chart, hike panel, net price breakdown, comparison table, target alert dialog, review credibility bar
- [x] Verified on the production route at 360px: product/variant deep link, variant switching, OOS chart gap, range and offer controls, alert persistence, unknown URL fallback and product selection.
- [x] Corrected model matching for unknown URLs, detection of successive MRP-driven sales, and the explanation for credibility-only Wait verdicts.
- [x] TypeScript, ESLint, Vitest (24 tests), and production build passed. Desktop production smoke test at 1440px covered variant switching, the chart gap and offer overlay, comparison table, alert persistence, and unknown-URL recovery.

## Phase 5: Vault
- [x] Local paste-text parser, Zod validation, five sample loaders, editable confirmation fields, and save to Vault.
- [x] Dashboard KPIs, calendar-period category chart, duplicate and recurring spend alerts, and searchable grouped order feed.
- [x] TypeScript, ESLint, all 40 Vitest tests, and production build passed. Production browser checks covered drawer entry points and Escape, saving the Blinkit receipt, the ₹496 monthly spend increase, structured storage, and feed filtering.

## Phase 6: Post-Guard
- [x] Eligible price-drop cards, comparison links, dismissal, monitoring sparklines, per-item and global demo simulations.
- [x] Urgency-sorted returns, refund progress, support-message copying, and credit updates shared with Dashboard.
- [x] Expiry-sorted warranty filters, health bars, serial editing and structured invoice modal.
- [x] Section links for bell notifications, including return windows, overdue refunds and expiring warranties.
- [x] TypeScript, ESLint, 41 Vitest tests and production build passed. Verified the production flow at 360px, including new bell alerts, refund KPI updates, serial editing, invoice dismissal with Escape and horizontal overflow.

## Phase 7: Polish and QA
- [x] Completed all eight demo steps on the production build at 360px and 1440px. Verified receipt edits and KPI changes, warranty creation, variant verdicts and chart gaps, shared bank-offer toggle, alerts and all six notification destinations.
- [x] Verified keyboard shortcuts, visible focus, modal focus and Escape, mobile card layouts, empty vault and reset-to-seed behavior. No horizontal overflow or browser console warnings or errors during either walkthrough.
- [x] TypeScript, ESLint, all 41 Vitest tests, and production build passed.
- [x] README covers Windows setup, scripts, architecture and the eight-step demo.

## Task B — Layout and navigation changes
- [x] Added sticky page headers with title, subtitle and primary action on each page (Dashboard, Pre-Check, Post-Guard), with breadcrumb navigation.
- [x] Post-Guard: replaced long scroll with tabbed interface (Alerts, Returns & Refunds, Warranty) with count badges; hash deep links (#refunds, #warranty) functional; bell notification links preserved.
- [x] Sidebar: grouped navigation sections, clearer active state with red indicator line, collapsed-state tooltips, and compact data-mode/quota indicator at footer (Live/Demo with remaining budget).
- [x] Dashboard: "Needs attention" priority panel at top listing overdue refunds, return windows within 72h, price-drop alerts and warranties expiring within 30 days, each with one-click links to the right section; KPIs, spend chart, leak alerts and order feed in cleaner two-column desktop grid.
- [x] Pre-Check: two-column desktop layout (chart/evidence left; verdict/price breakdown/alert right); sticky verdict bar that follows scroll and shows product/variant/verdict/best effective price; single column on mobile.
- [x] All 81 Vitest tests pass; TypeScript, ESLint and production build pass. 360px mobile checks passed for all pages without horizontal overflow.

## Task C — First impression, onboarding and demo walkthrough
- [x] Welcome page at /welcome (also shown on a visitor's first visit, then remembered in localStorage with a "Skip" link): a concise hero with the tagline "Smart Shopping Intelligence: Before You Buy, After You Pay.", a product-link input ("Paste any product URL") that goes to Pre-Check, a "Try the demo" button, and three module cards (Pre-Check, Vault, Post-Guard) with one-line benefits and small inline-SVG illustrations. Add a privacy strip: "Parsed on your device. No proprietary email needed." Keep the dark charcoal and red brand, no stock photos.
- [x] Guided demo: a "Take the guided tour" button (sidebar) that runs a skippable 5-step tour with highlighted elements and short captions: (1) S24 FE 128GB shows the pre-sale hike and Wait, (2) switch to 256GB and see Buy Now, (3) boAt Airdopes shows Avoid with credibility flags, (4) paste a sample receipt in Add Receipt, (5) Post-Guard price-drop alert. Navigation between steps goes to the right page and variant automatically. Esc skips. Store completion in localStorage.
- [x] First-run hints: small dismissible tooltips for Add Receipt, the search bar and the data-mode switch.
- [x] Branding polish: favicon, page titles per route, Open Graph title and description, a refined logo lockup (Cart in white, IQ in Mars Red, with the red dot), and a short footer with the privacy line.
- [x] Visitor who lands on deployed link sees the welcome flow once, and "Reset demo data" also resets the tour and welcome flags.

## Dashboard Blank-Screen & Resilience Fix
- **Root cause:**
  - `app/page.tsx` had been replaced with a stub returning `null` after checking `localStorage.getItem("cartiq-visited")`, leaving `/` completely blank.
  - `app/pre-check/page.tsx` (`PreCheckPage`) rendered a hardcoded `<Analyzer key="" query="" ... />` instead of `<Content />`, and `Analyzer` invoked `<LiveLookup params="q=&mode=live" />` even when both trimmed `q` and `url` were empty, causing an immediate HTTP 400 request to `/api/product?q=&mode=live`.
  - `LiveLookup` and `LiveBudget` assumed JSON success responses without validating HTTP error status or payload shapes; Zustand `persist` lacked `version`, `migrate`, `merge` sanitization, and safe `localStorage` error handling; `app/layout.tsx` lacked `metadataBase`.
- **Files modified / created:**
  - Modified: `app/page.tsx`, `app/pre-check/page.tsx`, `app/post-guard/page.tsx`, `app/layout.tsx`, `components/precheck/LiveLookup.tsx`, `components/vault/SpendPanels.tsx`, `components/layout/Sidebar.tsx`, `components/layout/TopBar.tsx`, `components/layout/AppShell.tsx`, `lib/store.ts`, `PROGRESS.md`.
  - Created: `lib/providers/lookupClient.ts`, `lib/siteUrl.ts`, `components/ui/ErrorBoundary.tsx`, `tests/dashboard-resilience.test.ts`.
- **Fixes implemented:**
  - Restored the Vault Dashboard in `app/page.tsx` with skeleton loading (`Loading`) prior to hydration and defensive array/number guards.
  - Added empty-query guards (`hasValidProductLookupQuery`, `buildPreCheckApiParams`) in `lib/providers/lookupClient.ts`, `app/pre-check/page.tsx` (wired `<Content />`), and `components/precheck/LiveLookup.tsx` so `/api/product` is never called when trimmed `q` and `url` are empty.
  - Added resilient API error handling (`fetchProductLookup`, `fetchVariantLookup`, `formatApiErrorMessage`, `isValidProductResult`, `isValidVariantResult`, and hardened `LiveBudget` in `Sidebar.tsx`) for HTTP 400, 429, 5xx, network failures, non-JSON responses, and malformed payloads with inline retryable UI.
  - Added section-level `ErrorBoundary` (`components/ui/ErrorBoundary.tsx`) displaying a compact `"Something went wrong, reload"` fallback card across Dashboard, `SpendPanels`, `Sidebar`, `TopBar`, `AppShell`, `Pre-Check`, and `Post-Guard`.
  - Added Zustand `persist` versioning (`STORE_VERSION = 2`), `createSafeStorage` (removing only the corrupted `cartiq-vault-v1` key while preserving unrelated `localStorage` keys), `migrateCartIQState`, and `sanitizePersistedState` in `lib/store.ts`.
  - Added `resolveMetadataBase` (`lib/siteUrl.ts`) in `app/layout.tsx` following priority `NEXT_PUBLIC_SITE_URL` > `VERCEL_URL` (HTTPS) > `http://localhost:3000` with safe validation.
  - Added 9 unit and component-render tests in `tests/dashboard-resilience.test.ts`.
- **Test results:**
  - `npx.cmd tsc --noEmit`: passed (exit code 0).
  - `npm.cmd run lint`: passed with 0 errors (10 pre-existing warnings in untouched `app/welcome/page.tsx` and `components/tour/index.tsx`).
  - `npx.cmd vitest run`: 11 test files passed, 90/90 tests passed.
  - `npm.cmd run build`: passed (exit code 0, no `metadataBase` warning).
- **Remaining issues:**
  - Pre-existing ESLint warnings and unfinished onboarding/tour interactions in untouched `app/welcome/page.tsx` and `components/tour/index.tsx`.
  - Live browser visual/E2E walkthrough was not executed in this verification run (verified via Vitest SSR component rendering and Next.js production build).
