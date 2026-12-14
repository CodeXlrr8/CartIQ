import { useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis, usePlotArea } from "recharts";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Toggle } from "@/components/ui/Toggle";
import { formatAxisDate, formatShortDate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { computePriceStats, sliceSeriesByDays, type DailyPricePoint, type HikeDetectionResult } from "@/lib/pricing";
import { SourceLabel } from "./SourceLabel";

function Crosshair({cx,cy}: {cx?:number;cy?:number}) {
  const plot = usePlotArea();
  if (!plot || cx == null || cy == null) return null;
  return <g pointerEvents="none">
    <line x1={plot.x} x2={plot.x+plot.width} y1={cy} y2={cy} stroke="var(--cq-muted)" strokeDasharray="3 4"/>
    <circle cx={cx} cy={cy} r={4} fill="var(--cq-text)" stroke="var(--cq-bg)" />
  </g>;
}

export function PriceHistory({ series, hikes, includeOffers, onOffersChange, live=false, source, fetchedAt, note }: {
  live?: boolean; series: DailyPricePoint[]; hikes: HikeDetectionResult; includeOffers: boolean; onOffersChange: (enabled: boolean) => void;
  source?: "live" | "demo"; fetchedAt?: string | number; note?: string;
}) {
  const [days, setDays] = useState<30 | 90 | 180>(180);
  const data = sliceSeriesByDays(series, days);
  const stats = computePriceStats(data, hikes.flaggedDates);
  const start = data[0]?.date;
  const zones = hikes.zones.filter(z => z.zoneEnd >= start);
  const lowOnRight = data.findIndex(p => p.date === stats.genuineLowestDate) >= data.length / 2;
  if (!series.length) return <Card>
    {source && fetchedAt !== undefined && <SourceLabel source={source} fetchedAt={fetchedAt} />}
    <h3 className={source ? "mt-3 text-base font-semibold tracking-tight" : "text-base font-semibold tracking-tight"}>Price history</h3>
    <EmptyIllustration className="mx-auto mt-4"/>
    <p className="my-2 text-center text-sm text-cq-muted">No prices recorded for this variant yet.</p>
    <Button size="sm" className="mx-auto flex" onClick={()=>document.getElementById("product-search")?.focus()}>Search another product</Button>
    {note && <p className="mt-2 text-xs text-cq-muted">{note}</p>}
  </Card>;
  return <Card delay={0.04} className="min-w-0 space-y-4 tabular">
    {source && fetchedAt !== undefined && <SourceLabel source={source} fetchedAt={fetchedAt} />}
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold tracking-tight">Price history</h3>
      <div className="flex gap-1">{([30,90,180] as const).map(n => <Pill key={n} active={days===n} onClick={() => setDays(n)}>{n} days</Pill>)}</div>
    </div>
    {note && <p className="text-xs text-cq-muted">{note}</p>}
    <dl className="grid grid-cols-3 gap-2">
      {[["Highest",stats.highest],["Average",stats.average],["Genuine lowest",stats.genuineLowest]].map(([label,price]) =>
        <div key={label}><dt className="text-xs text-cq-muted">{label}</dt><dd className={"text-lg font-bold " + (label==="Genuine lowest" ? "text-cq-green" : "")}>{stats.inStockDays && (label!=="Genuine lowest" || stats.genuineLowestDate) ? formatINR(Number(price)) : "—"}</dd></div>)}
    </dl>
    {zones.length > 0 && <div className="flex flex-wrap gap-2">{zones.map(z =>
      <span key={z.zoneStart} className="rounded-lg border border-cq-red/40 bg-cq-red/10 px-2 py-1 text-xs font-semibold">
        Pre-sale hike +{z.hikePct}% · {formatAxisDate(z.zoneStart)}–{formatAxisDate(z.zoneEnd)}
      </span>)}</div>}
    <div className="cq-history h-64 min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{top:26,right:12,bottom:0,left:0}}>
          <defs>
            <linearGradient id="priceAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--cq-text)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--cq-text)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} horizontal stroke="var(--cq-border)" strokeOpacity={0.7} strokeWidth={0.5} />
          <XAxis dataKey="date" tickFormatter={formatAxisDate} minTickGap={30} tick={{fontSize:11,fill:"var(--cq-muted)"}} />
          <YAxis width={62} domain={["auto","auto"]} tickFormatter={n => formatINR(n,{compact:true})} tick={{fontSize:11,fill:"var(--cq-muted)"}} />
          <Tooltip isAnimationActive={false} filterNull={false} cursor={{ stroke: "var(--cq-text)", strokeWidth: 1, strokeOpacity: 0.35 }} content={({active,label,coordinate}) => {
            const point = active && label ? data.find(p => p.date === label) : undefined;
            if (!point || !coordinate) return null;
            return <div className="pointer-events-none rounded-xl border border-cq-border bg-cq-bg px-3 py-2 text-xs tabular">
                <strong className="text-cq-text">{formatShortDate(point.date)}</strong>
                <p className="mt-1">Price · {point.price === null ? "—" : formatINR(point.price)}</p>
                <p className="text-cq-muted">MRP · {point.mrp > 0 ? formatINR(point.mrp) : "—"}</p>
                {includeOffers && point.effectivePrice !== null && <p>Effective · {formatINR(point.effectivePrice)}</p>}
                <p>{point.bestStore}</p>
                <p className={point.inStock ? "text-cq-green" : "text-cq-amber"}>{point.inStock ? "In stock" : live ? "No price observed" : "Out of stock"}</p>
            </div>;
          }} />
          {zones.map(z => <ReferenceArea key={z.zoneStart} x1={z.zoneStart < start ? start : z.zoneStart} x2={z.zoneEnd}
            fill="var(--cq-red)" fillOpacity={0.14} stroke="var(--cq-red)" strokeOpacity={0.45} />)}
          <Area name="Base price" dataKey="price" stroke="var(--cq-text)" strokeWidth={2} fill="url(#priceAreaFill)" connectNulls={false}
            activeDot={<Crosshair />} dot={stats.inStockDays < 7} isAnimationActive={false} />
          {includeOffers && <Line name="Effective price" dataKey="effectivePrice" stroke="var(--cq-green)" strokeDasharray="5 4" dot={false} connectNulls={false}
            isAnimationActive={false} />}
          {stats.genuineLowestDate && <ReferenceDot x={stats.genuineLowestDate} y={stats.genuineLowest} r={6} fill="var(--cq-green)" stroke="var(--cq-bg)" strokeWidth={2}
            label={{value:"Genuine low",position:lowOnRight ? "left" : "right",offset:10,fill:"var(--cq-green)",fontSize:11,fontWeight:600,stroke:"var(--cq-bg)",strokeWidth:3,paintOrder:"stroke"}} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2"><Toggle label={live ? "Show effective price" : "Include bank/UPI offers"} checked={includeOffers} onChange={onOffersChange} />
      {stats.oosDays > 0 && <p className="text-xs text-cq-muted">Gaps mark {stats.oosDays} {live ? "days without a price" : "out-of-stock days"}.</p>}</div>
  </Card>;
}
