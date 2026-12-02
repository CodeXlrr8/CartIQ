import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { Toggle } from "@/components/ui/Toggle";
import { formatAxisDate, formatShortDate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { computePriceStats, sliceSeriesByDays, type DailyPricePoint, type HikeDetectionResult } from "@/lib/pricing";

export function PriceHistory({ series, hikes, includeOffers, onOffersChange }: {
  series: DailyPricePoint[]; hikes: HikeDetectionResult; includeOffers: boolean; onOffersChange: (enabled: boolean) => void;
}) {
  const [days, setDays] = useState<30 | 90 | 180>(180);
  const data = sliceSeriesByDays(series, days);
  const stats = computePriceStats(data, hikes.flaggedDates);
  const start = data[0]?.date;
  if (!series.length) return <Card><h3 className="font-semibold">Price history</h3><p className="mt-2 text-sm text-cq-muted">No prices recorded for this variant yet.</p></Card>;
  return <Card className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-semibold">Price history</h3>
      <div className="flex gap-1">{([30,90,180] as const).map(n => <Pill key={n} active={days===n} onClick={() => setDays(n)}>{n} days</Pill>)}</div>
    </div>
    <dl className="grid grid-cols-3 gap-2">
      {[["Highest",stats.highest],["Average",stats.average],["Genuine lowest",stats.genuineLowest]].map(([label,price]) =>
        <div key={label}><dt className="text-xs text-cq-muted">{label}</dt><dd className={"text-lg font-bold " + (label==="Genuine lowest" ? "text-cq-green" : "")}>{stats.inStockDays && (label!=="Genuine lowest" || stats.genuineLowestDate) ? formatINR(Number(price)) : "—"}</dd></div>)}
    </dl>
    <div className="h-64 min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{top:26,right:12,bottom:0,left:0}}>
          <CartesianGrid vertical={false} stroke="var(--cq-border)" />
          <XAxis dataKey="date" tickFormatter={formatAxisDate} minTickGap={30} tick={{fontSize:11,fill:"var(--cq-muted)"}} />
          <YAxis width={62} domain={["auto","auto"]} tickFormatter={n => formatINR(n,{compact:true})} tick={{fontSize:11,fill:"var(--cq-muted)"}} />
          <Tooltip filterNull={false} content={({active,label}) => {
            const point = active && data.find(p => p.date === label);
            if (!point) return null;
            return <div className="rounded-xl border border-cq-border bg-cq-bg p-3 text-sm tabular">
              <strong>{formatShortDate(point.date)}</strong>
              {point.price === null ? <p>Out of stock</p> : <><p>{point.bestStore} · {formatINR(point.price)}</p>
                {includeOffers && point.effectivePrice !== null && <p>Effective · {formatINR(point.effectivePrice)}</p>}</>}
            </div>;
          }} />
          {hikes.zones.filter(z => z.zoneEnd >= start).map(z => <ReferenceArea key={z.zoneStart} x1={z.zoneStart < start ? start : z.zoneStart} x2={z.zoneEnd}
            fill="var(--cq-red)" fillOpacity={0.15} label={{value:"Pre-sale hike (+"+z.hikePct+"%)",position:"insideTopRight",fill:"var(--cq-red)",fontSize:11}} />)}
          <Line name="Base price" dataKey="price" stroke="var(--cq-text)" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
          {includeOffers && <Line name="Effective price" dataKey="effectivePrice" stroke="var(--cq-green)" strokeDasharray="5 4" dot={false} connectNulls={false} isAnimationActive={false} />}
          {stats.genuineLowestDate && <ReferenceDot x={stats.genuineLowestDate} y={stats.genuineLowest} r={5} fill="var(--cq-green)" stroke="var(--cq-bg)" />}
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2"><Toggle label="Include bank/UPI offers" checked={includeOffers} onChange={onOffersChange} />
      {stats.oosDays > 0 && <p className="text-xs text-cq-muted">Gaps mark {stats.oosDays} out-of-stock days.</p>}</div>
  </Card>;
}
