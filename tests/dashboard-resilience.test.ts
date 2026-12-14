import React, { type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navState = {
  pathname: "/",
  searchParams: new URLSearchParams(),
  push: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navState.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => navState.pathname,
  useSearchParams: () => navState.searchParams,
}));

import DashboardPage from "@/app/page";
import PreCheckPage from "@/app/pre-check/page";
import { ModeProvider } from "@/components/layout/DataMode";
import { Sidebar } from "@/components/layout/Sidebar";
import { LiveLookup } from "@/components/precheck/LiveLookup";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import {
  buildPreCheckApiParams,
  fetchProductLookup,
  fetchVariantLookup,
  hasValidProductLookupQuery,
} from "@/lib/providers/lookupClient";
import { resolveMetadataBase } from "@/lib/siteUrl";
import {
  STORE_STORAGE_KEY,
  STORE_VERSION,
  createSafeStorage,
  migrateCartIQState,
  sanitizePersistedState,
  useCartIQStore,
} from "@/lib/store";

function createMemoryLocalStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
    snapshot: () => Object.fromEntries(map.entries()),
  };
}

function withLiveMode(node: ReactElement) {
  return React.createElement(
    ModeProvider,
    { mode: "live" } as React.ComponentProps<typeof ModeProvider>,
    node
  );
}

beforeEach(() => {
  navState.pathname = "/";
  navState.searchParams = new URLSearchParams();
  navState.push.mockReset();
  useCartIQStore.getState().resetDemoData();
  useCartIQStore.getState().setDataMode("demo");
  useCartIQStore.getState().markHydrated();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Empty-query guard and Pre-Check lookup", () => {
  it("rejects empty and whitespace-only queries before calling /api/product", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    for (const badParams of [
      "",
      "q=",
      "q=&mode=live",
      "q=%20%20%20&mode=live",
      "url=&mode=live",
      "url=%20%20&mode=live",
      "mode=live",
    ]) {
      expect(hasValidProductLookupQuery(badParams)).toBe(false);
      const outcome = await fetchProductLookup(badParams);
      expect(outcome.ok).toBe(false);
    }

    expect(buildPreCheckApiParams("")).toBeNull();
    expect(buildPreCheckApiParams("   \t ")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const html = renderToStaticMarkup(
      React.createElement(LiveLookup, {
        params: "q=&mode=live",
        onSearch: vi.fn(),
        onVariant: vi.fn(),
      })
    );
    expect(html).toContain("Search a product to check live offers");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders PreCheckPage in live mode with empty query without mounting LiveLookup", () => {
    navState.pathname = "/pre-check";
    navState.searchParams = new URLSearchParams();

    const html = renderToStaticMarkup(
      withLiveMode(React.createElement(PreCheckPage))
    );

    expect(html).toContain("Pre-Check Intelligence");
    expect(html).toContain("Featured live products");
    expect(html).not.toContain("Product lookup unavailable");
    expect(html).not.toContain("Search a product to check live offers");
  });

  it("triggers /api/product for valid query or product URL", async () => {
    const sampleResponse = {
      source: "live",
      product: {
        store: "Amazon India",
        productId: "B09XS7JWHH",
        title: "Sony WH-1000XM5",
        slug: "sony-wh-1000xm5",
      },
      offers: [],
      fetchedAt: "2026-12-14T00:00:00.000Z",
      cached: false,
    };
    const fetchMock = vi.fn(async () => Response.json(sampleResponse));
    vi.stubGlobal("fetch", fetchMock);

    const qParams = buildPreCheckApiParams("Sony WH-1000XM5");
    expect(qParams?.toString()).toBe("q=Sony+WH-1000XM5&mode=live");
    const qOutcome = await fetchProductLookup(qParams!.toString());
    expect(qOutcome).toMatchObject({ ok: true, data: sampleResponse });

    const urlParams = buildPreCheckApiParams(
      "https://www.amazon.in/dp/B09XS7JWHH"
    );
    expect(urlParams?.get("url")).toBe("https://www.amazon.in/dp/B09XS7JWHH");
    expect(urlParams?.get("mode")).toBe("live");
    const urlOutcome = await fetchProductLookup(urlParams!.toString());
    expect(urlOutcome).toMatchObject({ ok: true, data: sampleResponse });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    navState.pathname = "/pre-check";
    navState.searchParams = new URLSearchParams({ q: "Sony WH-1000XM5" });
    const liveHtml = renderToStaticMarkup(
      withLiveMode(React.createElement(PreCheckPage))
    );
    expect(liveHtml).toContain("cq-shimmer");
    expect(liveHtml).toContain("h-64");
    expect(liveHtml).not.toContain("Review credibility");
  });
});

describe("API error handling", () => {
  it("handles HTTP 400, 429, 5xx, network errors, and invalid payloads gracefully", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: "Supply one supported URL or a search title." },
          { status: 400 }
        )
      )
    );
    expect(await fetchProductLookup("q=ok&mode=live")).toEqual({
      ok: false,
      status: 400,
      error: "Supply one supported URL or a search title.",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Rate limit", { status: 429 }))
    );
    const rateLimited = await fetchProductLookup("q=Sony&mode=live");
    expect(rateLimited.ok).toBe(false);
    if (!rateLimited.ok) {
      expect(rateLimited.status).toBe(429);
      expect(rateLimited.error).toMatch(/too many/i);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502 }))
    );
    const serverErr = await fetchProductLookup("q=Sony&mode=live");
    expect(serverErr.ok).toBe(false);
    if (!serverErr.ok) {
      expect(serverErr.status).toBe(502);
      expect(serverErr.error).toMatch(/temporarily unavailable/i);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    const netErr = await fetchProductLookup("q=Sony&mode=live");
    expect(netErr.ok).toBe(false);
    if (!netErr.ok) {
      expect(netErr.error).toMatch(/network error/i);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ unexpected: true }, { status: 200 }))
    );
    const invalidShape = await fetchProductLookup("q=Sony&mode=live");
    expect(invalidShape.ok).toBe(false);
    if (!invalidShape.ok) {
      expect(invalidShape.error).toMatch(/unexpected response/i);
    }

    const variantErr = await fetchVariantLookup("token=abcdef123&product=p1");
    expect(variantErr.ok).toBe(false);
  });
});

describe("ErrorBoundary and Dashboard resilience", () => {
  it("renders 'Something went wrong, reload' fallback card on section error and resets", () => {
    const errorState = ErrorBoundary.getDerivedStateFromError(
      new Error("Section crashed")
    );
    expect(errorState.hasError).toBe(true);

    const boundary = new ErrorBoundary({
      section: "Spending insights",
      children: React.createElement("div", null, "Healthy"),
    });
    boundary.state = errorState;
    const fallbackHtml = renderToStaticMarkup(
      boundary.render() as ReactElement
    );
    expect(fallbackHtml).toContain("Something went wrong, reload");
    expect(fallbackHtml).toContain("Reload");
    expect(fallbackHtml).toContain("Spending insights");

    boundary.setState = vi.fn((next) => {
      boundary.state = { ...boundary.state, ...(next as object) };
    });
    boundary.handleReload();
    expect(boundary.state.hasError).toBe(false);
    const recoveredHtml = renderToStaticMarkup(
      boundary.render() as ReactElement
    );
    expect(recoveredHtml).toBe("<div>Healthy</div>");
  });

  it("renders Dashboard instead of a blank screen, including in live mode", () => {
    const unhydratedHtml = renderToStaticMarkup(
      withLiveMode(React.createElement(DashboardPage))
    );
    expect(unhydratedHtml).toContain("Loading page");

    vi.spyOn(React, "useSyncExternalStore").mockImplementation(
      (_subscribe, getSnapshot) => getSnapshot()
    );
    useCartIQStore.getState().setDataMode("live");

    const dashboardHtml = renderToStaticMarkup(
      withLiveMode(React.createElement(DashboardPage))
    );
    const sidebarHtml = renderToStaticMarkup(
      withLiveMode(React.createElement(Sidebar))
    );

    expect(dashboardHtml).toContain("Vault Dashboard");
    expect(dashboardHtml).toContain("Smart Order Feed");
    expect(dashboardHtml).toContain("Category spend");
    expect(sidebarHtml).toContain("Dashboard");

    // Even if orders were somehow non-array at runtime, Dashboard renders safely
    useCartIQStore.setState({ orders: null as unknown as never[] });
    const emptyFallbackHtml = renderToStaticMarkup(
      withLiveMode(React.createElement(DashboardPage))
    );
    expect(emptyFallbackHtml).toContain("Vault Dashboard");
    expect(emptyFallbackHtml).toContain("0 orders in your vault.");
  });
});

describe("Persisted state versioning, corruption recovery, and migration", () => {
  it("removes only corrupted store JSON and preserves unrelated localStorage entries", () => {
    const ls = createMemoryLocalStorage({
      [STORE_STORAGE_KEY]: "{not-valid-json",
      "unrelated-key": "preserve-me",
    });
    const safe = createSafeStorage(ls);

    expect(safe.getItem(STORE_STORAGE_KEY)).toBeNull();
    expect(ls.getItem(STORE_STORAGE_KEY)).toBeNull();
    expect(ls.getItem("unrelated-key")).toBe("preserve-me");
  });

  it("preserves valid user data during migration and resets incompatible fields", () => {
    const validOrder = {
      id: "ord-user-1",
      store: "Amazon India",
      orderNo: "408-1234567",
      orderDate: "2026-12-01",
      items: [{ name: "Mechanical Keyboard", qty: 1, unitPrice: 4999 }],
      total: 4999,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: "2026-12-08",
      source: "paste",
    };

    const migrated = migrateCartIQState(
      {
        dataMode: "live",
        orders: [validOrder, { broken: true }],
        priceAlerts: "corrupted-not-array",
        guardWatches: [],
        readNotificationIds: ["n1", 42],
        avoidedOverpaySavings: 1500,
        sidebarCollapsed: true,
      },
      0
    );

    expect(migrated.dataMode).toBe("live");
    expect(migrated.orders).toHaveLength(1);
    expect(migrated.orders?.[0].id).toBe("ord-user-1");
    expect(Array.isArray(migrated.priceAlerts)).toBe(true);
    expect(migrated.priceAlerts!.length).toBeGreaterThan(0);
    expect(migrated.guardWatches).toEqual([]);
    expect(migrated.readNotificationIds).toEqual(["n1"]);
    expect(migrated.avoidedOverpaySavings).toBe(1500);
    expect(migrated.sidebarCollapsed).toBe(true);

    const incompatibleFuture = migrateCartIQState(
      { orders: "bad" },
      STORE_VERSION + 5
    );
    expect(Array.isArray(incompatibleFuture.orders)).toBe(true);
    expect(incompatibleFuture.orders!.length).toBeGreaterThan(0);

    const sanitized = sanitizePersistedState(
      { orders: "corrupted", avoidedOverpaySavings: -10 },
      useCartIQStore.getState()
    );
    expect(Array.isArray(sanitized.orders)).toBe(true);
    expect(sanitized.avoidedOverpaySavings).toBeGreaterThanOrEqual(0);

    vi.spyOn(React, "useSyncExternalStore").mockImplementation(
      (_subscribe, getSnapshot) => getSnapshot()
    );
    useCartIQStore.setState({
      ...useCartIQStore.getState(),
      ...migrated,
      hydrated: true,
    });
    const html = renderToStaticMarkup(React.createElement(DashboardPage));
    expect(html).toContain("Vault Dashboard");
    expect(html).toContain("Mechanical Keyboard");
  });
});

describe("metadataBase resolution", () => {
  it("follows priority NEXT_PUBLIC_SITE_URL > VERCEL_URL (https) > localhost:3000", () => {
    expect(
      resolveMetadataBase({
        NEXT_PUBLIC_SITE_URL: "https://cartiq.example.com",
        VERCEL_URL: "preview.vercel.app",
      }).toString()
    ).toBe("https://cartiq.example.com/");

    expect(
      resolveMetadataBase({
        NEXT_PUBLIC_SITE_URL: "not-a-valid-url",
        VERCEL_URL: "cartiq-preview.vercel.app",
      }).toString()
    ).toBe("https://cartiq-preview.vercel.app/");

    expect(
      resolveMetadataBase({
        VERCEL_URL: "http://cartiq-preview.vercel.app",
      }).toString()
    ).toBe("https://cartiq-preview.vercel.app/");

    expect(
      resolveMetadataBase({
        NEXT_PUBLIC_SITE_URL: "ftp://invalid.example.com",
        VERCEL_URL: "bad host name",
      }).toString()
    ).toBe("http://localhost:3000/");

    expect(resolveMetadataBase({}).toString()).toBe("http://localhost:3000/");
  });
});
