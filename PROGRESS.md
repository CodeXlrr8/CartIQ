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
