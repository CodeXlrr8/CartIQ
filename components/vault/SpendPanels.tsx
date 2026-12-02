import { useState } from "react";
import { startOfMonth, subMonths } from "date-fns";
import { Bar, BarChart, Line, LineChart, Pie, PieChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { computeSpendSummary, detectSpendLeaks, type SpendPeriod } from "@/lib/analytics";
import { toLocalISODate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import type { Order } from "@/lib/types";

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
  const total = current.reduce((sum,o) => sum+o.total,0);
  const days = Array.from({length:today.getDate()},(_,i) => ({ day:i+1, amount:0 }));
  for (const order of current) days[Number(order.orderDate.slice(8,10))-1].amount += order.total;
  return <>
    <p className="text-xs font-medium text-cq-muted">Monthly Spend</p>
    <p className="mt-2 tabular text-2xl font-bold">{formatINR(total)}</p>
    <div aria-label="Daily spending this month" className="my-1 h-8">
      <ResponsiveContainer width="100%" height="100%"><LineChart data={days}><Line dataKey="amount" stroke="var(--cq-muted)" strokeWidth={2} dot={days.length===1} isAnimationActive={false} /></LineChart></ResponsiveContainer>
    </div>
    <p className="text-xs text-cq-muted">{total>=previous ? "+" : "−"}{formatINR(Math.abs(total-previous))} vs last month</p>
  </>;
}

export function SpendPanels({orders}: {orders: Order[]}) {
  const [period,setPeriod] = useState<SpendPeriod>("month");
  const [bars,setBars] = useState(false);
  const scoped = period==="all" ? orders : calendarOrders(orders,period==="month" ? 1 : 3,new Date());
  const summary = computeSpendSummary(scoped,"all");
  const colors = ["var(--cq-text)", "var(--cq-muted)", "var(--cq-green)", "var(--cq-amber)", "var(--cq-border)", "var(--cq-bg)"];
  const data = summary.categories.map((category,i) => ({...category,fill:colors[i]}));
  const leaks = detectSpendLeaks(orders);
  return <div className="grid gap-4 xl:grid-cols-2">
    <Card><div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Category spend</h2>
      <select aria-label="Spend period" className="rounded-lg border border-cq-border bg-cq-bg p-2 text-xs" value={period} onChange={e=>setPeriod(e.target.value as SpendPeriod)}>
        <option value="month">This month</option><option value="3m">Last 3 months</option><option value="all">All</option>
      </select></div>
      <div className="mt-3 flex gap-1"><Pill active={!bars} onClick={()=>setBars(false)}>Donut</Pill><Pill active={bars} onClick={()=>setBars(true)}>Bars</Pill></div>
      {data.length ? <>
        <div className="my-3 h-44"><ResponsiveContainer width="100%" height="100%">
          {bars ? <BarChart data={data} layout="vertical"><XAxis type="number" hide/><YAxis type="category" dataKey="category" width={95} tick={{fill:"var(--cq-muted)",fontSize:11}}/><Bar dataKey="amount" radius={3} isAnimationActive={false}/></BarChart>
            : <PieChart><Pie data={data} nameKey="category" dataKey="amount" innerRadius="56%" outerRadius="88%" stroke="var(--cq-surface)" isAnimationActive={false}/></PieChart>}
        </ResponsiveContainer></div>
        <dl className="space-y-2 text-sm">{data.map(c=><div key={c.category} className="flex justify-between"><dt><span className="mr-2 inline-block size-2 rounded-full" style={{background:c.fill}}/>{c.category}</dt><dd>{formatINR(c.amount)} · {c.sharePct}%</dd></div>)}</dl>
      </> : <p className="py-6 text-sm text-cq-muted">No spending in this period.</p>}
    </Card>
    <Card id="leaks" className="space-y-4"><h2 className="text-lg font-semibold">Leak alerts</h2>
      {leaks.duplicates.map(d=><div key={d.id} className="rounded-xl border border-cq-amber/40 p-3"><p className="text-xs text-cq-amber">Possible duplicate</p><strong className="text-sm">{d.itemName}</strong><p className="text-xs text-cq-muted">{d.stores.join(" · ")} · {d.daysApart} days apart · {formatINR(d.potentialSavings)} potential savings</p></div>)}
      {leaks.subscriptions.length>0 && <div><h3 className="text-sm font-semibold">Recurring subscriptions · {formatINR(leaks.totalAnnualizedSubscriptions)}/year</h3>
        <ul className="divide-y divide-cq-border">{leaks.subscriptions.map(s=><li key={s.id} className="flex justify-between gap-3 py-2 text-xs"><span>{s.name}</span><span className="shrink-0 text-cq-muted">{formatINR(s.annualizedCost)}/year</span></li>)}</ul></div>}
      {!leaks.duplicates.length && !leaks.subscriptions.length && <p className="text-sm text-cq-muted">No duplicate purchases or recurring subscriptions found.</p>}
    </Card>
  </div>;
}
