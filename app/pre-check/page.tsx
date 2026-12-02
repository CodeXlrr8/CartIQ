"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { ProductReport } from "@/components/precheck/ProductReport";
import { resolveCatalogQuery } from "@/lib/pricing";
import { useCartIQStore } from "@/lib/store";

function Analyzer({ query, variantId }: { query: string; variantId: string | null }) {
  const router = useRouter();
  const products = useCartIQStore(s => s.products);
  const [input, setInput] = useState(query.startsWith("prod-") ? "" : query);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(timer);
  }, []);
  const match = resolveCatalogQuery(query || products[0]?.id || "", products);
  const product = match.product;
  const variant = product?.variants.find(v => v.id === variantId) ?? match.variant;
  function select(id: string, variant?: string) {
    const params = new URLSearchParams({ product: id });
    if (variant) params.set("variant", variant);
    router.push("/pre-check?" + params, { scroll: false });
  }
  return <main className="space-y-5 tabular">
    <h1 className="text-3xl font-bold tracking-tight">Pre-Check Intelligence</h1>
    <Card className="space-y-4">
      <form className="flex gap-2" onSubmit={event => {
        event.preventDefault();
        if (input.trim()) router.push("/pre-check?url=" + encodeURIComponent(input.trim()), { scroll: false });
      }}>
        <input aria-label="Product URL or name" className="min-w-0 flex-1 rounded-xl border border-cq-border bg-cq-bg px-3 text-sm" placeholder="Paste a product URL or search by name" value={input} onChange={e => setInput(e.target.value)} />
        <Button variant="primary" type="submit" disabled={!input.trim()}>Analyze</Button>
      </form>
      {products.length>0 && <p className="text-xs text-cq-muted">Try a demo product</p>}
      <div className="flex flex-wrap gap-2">{products.map(p => <Pill key={p.id} active={p.id === product?.id} onClick={() => select(p.id)}>{p.title}</Pill>)}</div>
    </Card>
    {!ready ? <Skeleton className="h-72" /> : product && variant ?
      <ProductReport key={variant.id} product={product} variant={variant} onVariant={id => select(product.id, id)} /> :
      <EmptyState icon={<Search />} title="Not in demo catalog" description={products.length ? "Choose a demo product to explore its prices and reviews." : "No demo products are available."} action={<div className="flex flex-wrap justify-center gap-2">{match.suggestions.map(p => <Pill key={p.id} onClick={() => select(p.id)}>{p.title}</Pill>)}</div>} />}
  </main>;
}

function Content() {
  const params = useSearchParams();
  const query = params.get("url") || params.get("product") || "";
  const variantId = params.get("variant");
  return <Analyzer key={query} query={query} variantId={variantId} />;
}

export default function PreCheckPage() {
  return <Suspense fallback={<Skeleton className="h-72" />}><Content /></Suspense>;
}
