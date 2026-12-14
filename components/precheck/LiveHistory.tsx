import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { detectHikesWithGate } from "@/lib/pricing";
import { liveSeries } from "@/lib/pricing/liveHistory";
import type { ListingSnapshot } from "@/lib/providers/types";
import { PriceHistory } from "./PriceHistory";
import { SourceLabel } from "./SourceLabel";

/** Search-only live results: saved snapshots instead of the mapped product page. */
export function LiveHistory({rows,fetchedAt}:{rows:ListingSnapshot[];fetchedAt:string}) {
  const variants=[...new Set(rows.map(row=>row.variant_key))].sort();
  const [selected,setSelected]=useState("");
  const [effective,setEffective]=useState(false);
  const variant=variants.includes(selected) ? selected : variants[0];
  const {series,count,start}=liveSeries(rows.filter(row=>row.variant_key===variant));
  const gate=detectHikesWithGate(series);
  return <>
    {variants.length>0 && <label className="flex flex-wrap items-center gap-2 text-sm">History variant
      <select className="rounded border border-cq-border bg-cq-bg p-2" value={variant} onChange={e=>setSelected(e.target.value)}>
        {variants.map(v=><option key={v}>{v}</option>)}</select></label>}
    {gate.ready ? <PriceHistory live source="live" fetchedAt={fetchedAt} series={series} hikes={gate.hikes}
      includeOffers={effective} onOffersChange={setEffective}/> :
      <Card><SourceLabel source="live" fetchedAt={fetchedAt}/>
        <h3 className="mt-3 font-semibold">Price history</h3>
        <p className="mt-2 text-sm">Tracking since {start || fetchedAt.slice(0,10)}. Needs 7+ days of data for hike detection.</p>
        <p className="mt-1 text-sm text-cq-muted">Collecting history: {count} {count===1 ? "day" : "days"} so far.</p></Card>}
  </>;
}
