import { useState } from "react";
import { startOfMonth, subMonths } from "date-fns";
import { Copy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCartIQStore } from "@/lib/store";
import { Card } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Pill } from "@/components/ui/Pill";
import { Sparkline } from "@/components/ui/Sparkline";
import { TrendChip } from "@/components/ui/TrendChip";
import { computeSpendSummary, detectSpendLeaks, type SpendPeriod } from "@/lib/analytics";
import { toLocalISODate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import type { Category, Order } from "@/lib/types";

// Palette-only segments (opacity variants included) so the donut never
// introduces a colour outside the brand tokens.
const categoryColors: Record<Category, string> = {
  Electronics: "var(--cq-text)",
  Fashion: "var(--cq-muted)",
  Groceries: "var(--cq-green)",
  Subscriptions: "var(--cq-amber)",
  Home: "color-mix(in srgb, var(--cq-muted) 55%, transparent)",
  Other: "color-mix(in srgb, var(--cq-muted) 28%, transparent)",
};

function calendarOrders(orders: Order[], months: number, today: Date) {
  const first = toLocalISODate(startOfMonth(subMonths(today, months-1)));
  const last = toLocalISODate(today);
  return orders.filter(o => o.orderDate >= first && o.orderDate.slice(0,10) <= last);
}

export function MonthlySpend({orders}: {orders: Order[]}) {
  const today = new Date();
  const current = calendarOrders(orders,1,today);
  const last = toLocalISODate(subMonths(startOfMonth(today),1)).slice(0,7);
  const previous = orders.filter(o => o.orderDate.startsWith(last)).reduce((sum,o) => sum+o.total,0);
  const totalSpend = current.reduce((sum,o) => sum+o.total,0);
  const days = Array<number>(today.getDate()).fill(0);
  for (const order of current) {
    const dayIndex = Number(order.orderDate.slice(8, 10)) - 1;
    if (dayIndex >= 0 && dayIndex < days.length) {
      days[dayIndex] += order.total;
    }
  }
  const delta = totalSpend - previous;
  return <>
    <p className="text-xs font-medium text-cq-muted">Monthly Spend</p>
    <p className="mt-2 text-2xl font-bold"><CountUp value={totalSpend} format={n => formatINR(n)} /></p>
    <div className="my-2">
      <Sparkline
        points={days}
        color="var(--cq-muted)"
        label="Daily spending this month"
        className="h-8"
      />
    </div>
    <div className="mt-1">
      <TrendChip delta={delta} format={formatINR} good="down" caption="vs last month" />
    </div>
  </>;
}

export function SpendPanels({orders}: {orders: Order[]}) {
  const addReceipt = useCartIQStore(s => s.openReceiptDrawer);
  const [period,setPeriod] = useState<SpendPeriod>("month");
  const [bars,setBars] = useState(false);
  const scoped = period==="all" ? orders : calendarOrders(orders,period==="month" ? 1 : 3,new Date());
  const summary = computeSpendSummary(scoped,"all");
  const data = summary.categories.map(entry => ({ ...entry, fill: categoryColors[entry.category] }));
  const total = data.reduce((sum, c) => sum + c.amount, 0);
  const leaks = detectSpendLeaks(orders);
  return <div className="grid gap-4 xl:grid-cols-2">
    <ErrorBoundary section="Category spend">
    <Card delay={0.12}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-cq-text">Category spend</h2>
        <select aria-label="Spend period" className="h-9 rounded-lg border border-cq-border bg-cq-bg px-2 text-xs" value={period} onChange={e=>setPeriod(e.target.value as SpendPeriod)}>
          <option value="month">This month</option><option value="3m">Last 3 months</option><option value="all">All</option>
        </select></div>
      <div className="mt-4 flex gap-1"><Pill active={!bars} onClick={()=>setBars(false)}>Donut</Pill><Pill active={bars} onClick={()=>setBars(true)}>Bars</Pill></div>
      {data.length ? <>
        <div className="relative my-4 h-56">
          <ResponsiveContainer width="100%" height="100%">
            {bars ? <BarChart data={data} layout="vertical">
              <CartesianGrid vertical={false} stroke="var(--cq-border)" strokeOpacity={0.6} />
              <XAxis type="number" hide/><YAxis type="category" dataKey="category" width={95} tick={{fill:"var(--cq-muted)",fontSize:11}}/><Bar dataKey="amount" radius={3} isAnimationActive={false}/></BarChart>
              : <PieChart><Pie data={data} nameKey="category" dataKey="amount" innerRadius="64%" outerRadius="92%" stroke="var(--cq-surface)"
                activeShape={{ stroke: "var(--cq-text)", strokeWidth: 1.5 }}
                inactiveShape={{ fillOpacity: 0.45 }}
                isAnimationActive={false}/></PieChart>}
          </ResponsiveContainer>
          {!bars && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular text-base font-bold" title={formatINR(total)}>{formatINR(total,{compact:total>=1000000})}</span>
            <span className="text-[11px] text-cq-muted">Total spend</span>
          </div>}
        </div>
        <dl className="grid gap-1.5 text-sm">{data.map(c =>
          <div key={c.category} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-cq-text/[0.03]">
            <dt className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{background:c.fill}}/>
              <span className="truncate">{c.category}</span>
            </dt>
            <dd className="shrink-0 tabular font-medium">{formatINR(c.amount)} <span className="font-normal text-cq-muted">· {c.sharePct}%</span></dd>
          </div>)}</dl>
      </> : <div className="flex flex-col items-center py-6 text-center">
        <EmptyIllustration />
        <p className="mt-3 text-sm text-cq-muted">No spending in this period.</p>
        <Button size="sm" className="mt-4" onClick={orders.length ? () => setPeriod("all") : addReceipt}>{orders.length ? "Show all time" : "Add a receipt"}</Button>
      </div>}
    </Card>
    </ErrorBoundary>
    <ErrorBoundary section="Leak alerts">
    <Card id="leaks" delay={0.16} className="space-y-4"><h2 className="text-lg font-semibold tracking-tight text-cq-text">Leak alerts</h2>
      {leaks.duplicates.map(d=><Card key={d.id} variant="secondary" padding="sm" className="space-y-1.5">
        <Badge tone="amber" icon={<Copy className="h-3 w-3" aria-hidden="true" />}>Possible duplicate</Badge>
        <p className="text-sm font-semibold">{d.itemName}</p>
        <p className="text-xs text-cq-muted tabular">{d.stores.join(" · ")} · {d.daysApart} days apart · {formatINR(d.potentialSavings)} potential savings</p>
      </Card>)}
      {leaks.subscriptions.length>0 && <div><h3 className="text-sm font-semibold">Recurring subscriptions · <span className="tabular">{formatINR(leaks.totalAnnualizedSubscriptions)}/year</span></h3>
        <ul className="divide-y divide-cq-border">{leaks.subscriptions.map(s=><li key={s.id} className="flex justify-between gap-3 py-2 text-xs"><span>{s.name}</span><span className="shrink-0 text-cq-muted tabular">{formatINR(s.annualizedCost)}/year</span></li>)}</ul></div>}
      {!leaks.duplicates.length && !leaks.subscriptions.length && <div className="flex flex-col items-center py-4 text-center">
        <EmptyIllustration />
        <p className="mt-3 text-sm text-cq-muted">No duplicate purchases or recurring subscriptions found.</p>
        <Button size="sm" className="mt-4" onClick={addReceipt}>Add a receipt</Button>
      </div>}
    </Card>
    </ErrorBoundary>
  </div>;
}
