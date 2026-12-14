"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { featuredLive } from "@/config/featuredLive";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Skeleton } from "@/components/ui/Skeleton";
import { LiveLookup } from "@/components/precheck/LiveLookup";
import { useDataMode } from "@/components/layout/DataMode";
import { ProductReport } from "@/components/precheck/ProductReport";
import { resolveCatalogQuery } from "@/lib/pricing";
import {
  buildPreCheckApiParams,
  buildPreCheckSearchParams,
} from "@/lib/providers/lookupClient";
import { useCartIQStore } from "@/lib/store";

function Analyzer({ query, variantId, catalogLink, featured }: { query: string; variantId: string | null; catalogLink:boolean; featured:boolean }) {
  const router = useRouter();
  const mode = useDataMode();
  const products = useCartIQStore(s => s.products);
  const trimmedQuery = query.trim();
  const [input, setInput] = useState(trimmedQuery.startsWith("prod-") ? "" : trimmedQuery);
  const apiParams = buildPreCheckApiParams(trimmedQuery, { featured });
  const live = mode === "live" && !catalogLink && apiParams !== null;
  const match = resolveCatalogQuery(trimmedQuery || products[0]?.id || "", products);
  const product = match.product;
  const variant = product?.variants.find(v => v.id === variantId) ?? match.variant;
  function search(title:string) {
    const nextParams = buildPreCheckSearchParams(title);
    if (!nextParams) return;
    router.push("/pre-check?" + nextParams, { scroll: false });
  }
  function select(id: string, variant?: string) {
    const params = new URLSearchParams({ product: id });
    if (variant) params.set("variant", variant);
    router.push("/pre-check?" + params, { scroll: false });
  }
  return <div className="space-y-6 tabular">
    <header className="sticky top-0 bg-cq-bg/80 backdrop-blur-sm z-10 border-b border-cq-border px-4 py-3">
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4 sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-cq-text">Pre-Check Intelligence</h1>
          <p className="mt-1 text-sm text-cq-muted">Compare stores, catch fake hikes, and confirm the genuine low before you pay.</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm text-cq-text hover:underline">
            Dashboard
          </Link>
          <Link href="/post-guard" className="text-sm text-cq-text hover:underline">
            Post-Guard
          </Link>
        </div>
      </div>
      <nav className="mt-2 flex gap-2 text-xs text-cq-muted" aria-label="breadcrumb">
        <span className="relative">Pre-Check</span>
        <span className="separator-x-1 inline-block h-0.5 w-0.5 bg-cq-border"></span>
        <span>Intelligence</span>
      </nav>
    </header>

    <div className="space-y-6 tabular">
      <Card className="space-y-4">
        <form className="flex gap-2" onSubmit={event => {
          event.preventDefault();
          if (input.trim()) search(input.trim());
        }}>
          <input id="product-search" aria-label="Product URL or name" className="min-w-0 flex-1 rounded-xl border border-cq-border bg-cq-bg px-3 py-2 text-sm" placeholder="Paste a product URL or search by name" value={input} onChange={e => setInput(e.target.value)} />
          <Button variant="primary" type="submit" disabled={!input.trim()}>Analyze</Button>
        </form>
        {mode==="live" && <div><p className="mb-2 text-xs font-medium text-cq-muted">Featured live products</p>
          <div className="flex flex-wrap gap-2">{featuredLive.map(title=><Pill key={title} active={featured && trimmedQuery===title} onClick={()=>router.push("/pre-check?"+new URLSearchParams({featured:title}),{scroll:false})}>{title}</Pill>)}</div></div>}
        {products.length>0 && <p className="text-xs font-medium text-cq-muted">Try a demo product</p>}
        <div className="flex flex-wrap gap-2">{products.map(p => <Pill key={p.id} active={!live && p.id === product?.id} onClick={() => select(p.id)}>{p.title}</Pill>)}</div>
      </Card>

      {live && apiParams ? (
        <ErrorBoundary section="Live product lookup">
          <LiveLookup key={apiParams.toString()} params={apiParams.toString()} onSearch={search} onVariant={select} />
        </ErrorBoundary>
      ) : product && variant ?
        <ErrorBoundary section="Product analysis">
          <ProductReport key={variant.id} product={product} variant={variant} onVariant={id => select(product.id, id)} />
        </ErrorBoundary>
        : <EmptyState icon={<Search />} title="Not in demo catalog" description={products.length ? "Choose a demo product to explore its prices and reviews." : "No demo products are available."} action={<div className="flex flex-wrap justify-center gap-2">{match.suggestions.map(p => <Pill key={p.id} onClick={() => select(p.id)}>{p.title}</Pill>)}</div>} />
      }
    </div>
  </div>;
}

function Content() {
  const params = useSearchParams();
  const featuredParam = params.get("featured")?.trim() ?? "";
  const urlParam = params.get("url")?.trim() ?? "";
  const qParam = params.get("q")?.trim() ?? "";
  const productParam = params.get("product")?.trim() ?? "";
  const query = featuredParam || urlParam || qParam || productParam;
  const variantId = params.get("variant");
  const catalogLink = Boolean(productParam) && !urlParam && !qParam && !featuredParam;
  return <Analyzer key={query} query={query} featured={Boolean(featuredParam)} variantId={variantId} catalogLink={catalogLink} />;
}

export default function PreCheckPage() {
  return <Suspense fallback={<div className="space-y-6" role="status"><span className="sr-only">Loading Pre-Check</span><Skeleton className="h-8 w-64" /><Skeleton className="h-32" /><Skeleton className="h-72" /></div>}><Content /></Suspense>;
}