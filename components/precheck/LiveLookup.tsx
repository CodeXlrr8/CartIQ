import { LiveHistory } from "./LiveHistory";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { TargetAlert } from "./TargetAlert";
import { ProductReport } from "./ProductReport";
import { SourceLabel } from "./SourceLabel";
import { useCartIQStore } from "@/lib/store";
import { formatINR } from "@/lib/format";
import {
  fetchProductLookup,
  fetchVariantLookup,
  hasValidProductLookupQuery,
} from "@/lib/providers/lookupClient";
import type { ProductResult } from "@/lib/providers/types";

/** Lets the sidebar budget meter refresh after any live call (lookup, variant or quota error). */
function notifyBudget() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("cartiq:quota"));
  }
}

export function LiveLookup({params,onSearch,onVariant}: {
  params:string; onSearch:(title:string)=>void; onVariant:(product:string,variant:string)=>void;
}) {
  const hasQuery = hasValidProductLookupQuery(params);
  const [result,setResult] = useState<ProductResult>();
  const [error,setError] = useState("");
  const [retryCount,setRetryCount] = useState(0);
  const [title,setTitle] = useState("");
  const [target,setTarget] = useState<ProductResult["offers"][number]>();
  const [switching,setSwitching] = useState(false);
  const [variantError,setVariantError] = useState("");
  const products = useCartIQStore(s=>s.products);
  useEffect(()=>{
    if (!hasQuery) return;
    const abort = new AbortController();
    async function lookup() {
      const outcome = await fetchProductLookup(params, abort.signal);
      if (abort.signal.aborted || (!outcome.ok && outcome.aborted)) return;
      if (outcome.ok) {
        setResult(outcome.data);
        setError("");
      } else {
        setResult(undefined);
        setError(outcome.error);
      }
      notifyBudget();
    }
    void lookup();
    return ()=>abort.abort();
  },[params, hasQuery, retryCount]);
  /** One lazy product-details call for the picked variant; cached for 24h server-side. */
  async function pickVariant(variantId: string) {
    const details = result?.details;
    if (!details || switching || details.variantKey === variantId) return;
    const token = details.variantTokens[variantId];
    if (!token) { setVariantError("That variant is not available from the live source yet."); return; }
    setSwitching(true); setVariantError("");
    try {
      const query = new URLSearchParams({token,product:result!.product.productId});
      const outcome = await fetchVariantLookup(query.toString());
      if (!outcome.ok) {
        if (!outcome.aborted) {
          setVariantError(outcome.error);
          notifyBudget();
        }
        return;
      }
      const body = outcome.data;
      setResult(prev => prev?.details ? {...prev,
        details:{...body.details,history:[...body.details.history,...(body.snapshots ?? [])]},
        offers:body.offers,snapshots:body.snapshots ?? prev.snapshots,fetchedAt:body.fetchedAt,cached:body.cached ?? prev.cached} : prev);
      notifyBudget();
    } finally { setSwitching(false); }
  }
  const fallback = <form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(title.trim()) onSearch(title.trim());}}>
    <input aria-label="Search by product title" required minLength={2} maxLength={200} placeholder="Product title and model"
      className="min-w-0 flex-1 rounded-lg border border-cq-border bg-cq-bg p-2" value={title} onChange={e=>setTitle(e.target.value)}/>
    <Button type="submit">Search by title</Button></form>;
  if (!hasQuery) {
    return <Card><h2 className="text-base font-semibold tracking-tight text-cq-text">Search a product to check live offers</h2><p className="mt-1 text-sm text-cq-muted">Enter a product title or paste an Amazon India, Flipkart, or Croma link.</p>{fallback}</Card>;
  }
  if (!result && !error) return <Skeleton className="h-64" />;
  const demo = result?.source==="demo" && products.find(p=>p.id===result.product.productId);
  if (demo && result) {
    const variant = demo.variants.find(v=>v.id===result.offers[0]?.variantId) ?? demo.variants[0];
    return <><p className="text-sm text-cq-muted">{result.quotaReached ? "Live quota reached, showing demo data" : "Live search is unavailable. Showing a demo product."}</p>
      <ProductReport product={demo} variant={variant} onVariant={id=>onVariant(demo.id,id)}/></>;
  }
  if (!result) return <Card><h2 className="text-base font-semibold tracking-tight text-cq-text">Product lookup unavailable</h2><p role="alert" className="mt-1 text-sm text-cq-muted">{error}</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={()=>{setError("");setRetryCount(c=>c+1);}}>Try again</Button></div>{fallback}</Card>;
  if (result.details) {
    // Same report layout as demo products, driven entirely by the live product page.
    const details = result.details;
    const product = details.product;
    const variant = product.variants.find(v=>v.id===details.variantKey) ?? product.variants[0];
    return <>
      {variantError && <Card><p role="alert" className="text-sm text-cq-red">{variantError}</p></Card>}
      <ProductReport key={details.variantKey} product={product} variant={variant} onVariant={pickVariant}
        live={{details,fetchedAt:result.fetchedAt,switching}}/>;
    </>;
  }
  // Search-only live result: the product page could not be opened, so panels degrade to empty states.
  return <>
    <Card className="space-y-2">
      <SourceLabel source="live" fetchedAt={result.fetchedAt}/>
      <h2 className="break-words text-lg font-semibold tracking-tight text-cq-text">{result.product.title}</h2>
      <p className="text-sm text-cq-muted">The product page could not be opened for this listing, so only search offers are shown. Variant matching is best-effort for live results.</p>
      {fallback}
    </Card>
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Compare stores</h3>
        <SourceLabel source="live" fetchedAt={result.fetchedAt}/></div>
      {!result.offers.length ? <><p className="mt-2 text-sm">No matching offers found. Try a more descriptive product title.</p>{fallback}</> : <>
        <p className="my-2 text-xs text-cq-muted">Effective prices include reported fees. Confirm availability and final charges at checkout.</p>
        <table className="block w-full text-left text-sm lg:table"><thead className="hidden lg:table-header-group"><tr>{["Seller / listing","Price","Effective price","Listing rating","Alert"].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody className="grid gap-2 lg:table-row-group">{result.offers.map((o,i)=><tr key={i} className="block rounded-lg border border-cq-border p-3 lg:table-row">
            <td className="block p-2 lg:table-cell"><strong>{o.seller ?? o.store}</strong><br/>{o.link ? <a className="underline" href={o.link} target="_blank" rel="noopener noreferrer">{o.listingTitle}</a> : o.listingTitle}</td>
            {[["Price",formatINR(o.price)],["Effective price",formatINR(o.netEffective)],["Listing rating",o.rating==null ? "Unavailable" : o.rating+"/5"]].map(([label,value])=><td key={label} className="flex justify-between p-2 lg:table-cell"><span className="lg:hidden">{label}</span>{value}</td>)}
            <td className="block p-2 lg:table-cell"><Button size="sm" onClick={()=>setTarget(o)}>Set Target Price Alert</Button></td>
          </tr>)}</tbody></table></>}
    </Card>
    <LiveHistory rows={result.snapshots ?? []} fetchedAt={result.fetchedAt}/>
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Review credibility</h3>
        <SourceLabel source="live" fetchedAt={result.fetchedAt}/></div>
      <p className="mt-2 text-sm text-cq-muted">Not available — credibility needs the review sample from the product page.</p>
    </Card>
    {target && <TargetAlert productId={result.product.productId} title={result.product.title} offer={target} price={target.netEffective} onClose={()=>setTarget(undefined)}/>}
  </>;
}
