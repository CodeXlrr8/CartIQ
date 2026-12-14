import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyIllustration } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { evaluateWarranty } from "@/lib/guard";
import { formatShortDate } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { Order } from "@/lib/types";

function Invoice({order}: {order: Order}) {
  const warranty = order.warranty!;
  const subtotal = order.items.reduce((sum,i)=>sum+i.qty*i.unitPrice,0);
  const adjustment = Math.round((order.total-subtotal)*100)/100;
  const money = (value:number)=>formatINR(value,{decimals:true});
  return <article className="min-w-0 space-y-4 break-words tabular">
    <header><h3 className="text-xl font-bold">{order.store}</h3><p className="text-sm text-cq-muted">Order {order.orderNo} · {formatShortDate(order.orderDate)}</p></header>
    <table className="block w-full table-fixed text-left text-xs sm:table"><thead className="hidden sm:table-header-group"><tr className="border-b border-cq-border text-cq-muted">
      <th className="w-[34%] py-2">Item</th><th className="w-[10%]">Qty</th><th className="text-right">Unit price</th><th className="text-right">Amount</th></tr></thead>
      <tbody className="grid gap-2 sm:table-row-group">{order.items.map((i,n)=>
        <tr key={n} className="block rounded-lg border border-cq-border p-3 align-top sm:table-row sm:border-x-0 sm:border-t-0">
          <td className="block py-2 pr-1 font-medium sm:table-cell">{i.name}<small className="block text-cq-muted">{i.variant}</small></td>
          {[["Qty", i.qty], ["Unit price", money(i.unitPrice)], ["Amount", money(i.qty*i.unitPrice)]].map(([label,value])=>
            <td key={label} className="flex justify-between py-1 sm:table-cell sm:text-right"><span className="text-cq-muted sm:hidden">{label}</span>{value}</td>)}
        </tr>)}</tbody></table>
    <dl className="space-y-1 text-sm"><div className="flex justify-between"><dt>Item subtotal</dt><dd>{money(subtotal)}</dd></div>
      {adjustment!==0 && <div className="flex justify-between"><dt>Other charges / discounts</dt><dd>{money(adjustment)}</dd></div>}
      <div className="flex justify-between font-bold"><dt>Order total</dt><dd>{money(order.total)}</dd></div></dl>
    <section className="rounded-xl border border-cq-border p-3 text-sm"><h4 className="font-semibold">Warranty · {warranty.months} months</h4>
      <p>{formatShortDate(warranty.startsOn)} – {formatShortDate(warranty.expiresOn)}</p><p>Serial · {warranty.serial || "Not recorded"}</p></section>
  </article>;
}

export function WarrantyVault({orders,now}: {orders:Order[]; now:Date}) {
  const [filter,setFilter] = useState("Active");
  const [editing,setEditing] = useState("");
  const [serial,setSerial] = useState("");
  const [invoiceId,setInvoiceId] = useState("");
  const update = useCartIQStore(s=>s.updateOrderSerial);
  const addReceipt = useCartIQStore(s=>s.openReceiptDrawer);
  const rows = orders.map(o=>evaluateWarranty(o,now)).filter(w=>w!==null)
    .filter(w=>filter==="Active" ? w.status!=="expired" : w.status===(filter==="Expiring" ? "expiring" : "expired"))
    .sort((a,b)=>a.expiresOn.localeCompare(b.expiresOn));
  const invoice = orders.find(o=>o.id===invoiceId && o.warranty);
  return <section id="warranty" className="scroll-mt-20 space-y-4">
    <h2 id="warranties" className="scroll-mt-20 text-lg font-semibold tracking-tight text-cq-text">Digital Warranty Vault</h2>
    <div className="flex flex-wrap gap-2">{["Active","Expiring","Expired"].map(v=><Pill active={filter===v} key={v} onClick={()=>{setFilter(v);setEditing("");}}>{v}</Pill>)}</div>
    {!rows.length && <div className="flex flex-col items-center gap-3 rounded-2xl border border-cq-border bg-cq-surface px-6 py-8 text-center">
      <EmptyIllustration />
      <p className="text-sm text-cq-muted">No {filter.toLowerCase()} warranties.</p>
      {filter==="Active" ? <Button size="sm" onClick={addReceipt}>Add a receipt</Button> :
        <Button size="sm" onClick={()=>setFilter("Active")}>Show active warranties</Button>}
    </div>}
    <div className="grid gap-4 md:grid-cols-2">{rows.map(w=>{
      const {order}=w;
      const tone=w.status==="expired" ? "muted" : w.status==="expiring" ? "amber" : "green";
      return <Card key={order.id} className="min-w-0 space-y-4 break-words">
        <header><h3 className="text-sm font-semibold text-cq-text">{order.items[0]?.name}</h3><p className="mt-0.5 text-xs text-cq-muted">{order.store} · Purchased {formatShortDate(order.orderDate)}</p></header>
        <div className="space-y-1.5"><ProgressBar value={w.percentRemaining} tone={tone} ariaLabel="Warranty remaining" className={tone==="muted" ? "bg-cq-border" : undefined}/>
          <p className="text-sm">{w.remainingLabel}</p><p className="text-xs text-cq-muted">Expires {formatShortDate(w.expiresOn)}</p></div>
        <p className="text-sm">{w.serial ? "Serial · "+w.serial : "Order · "+order.orderNo}</p>
        {editing===order.id ? <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();update(order.id,serial);setEditing("");toast({title:"Serial number saved",tone:"success"});}}>
          <label className="w-full text-xs">Serial number<input autoFocus className="mt-1 block w-full rounded-lg border border-cq-border bg-cq-bg p-2" value={serial} onChange={e=>setSerial(e.target.value)}/></label>
          <Button type="submit" size="sm">Save serial</Button><Button size="sm" onClick={()=>setEditing("")}>Cancel</Button></form>
          : <div className="flex flex-wrap gap-2"><Button size="sm" onClick={()=>{setSerial(w.serial ?? "");setEditing(order.id);}}>Edit serial</Button>
          <Button size="sm" onClick={()=>setInvoiceId(order.id)}>View invoice</Button></div>}
      </Card>;
    })}</div>
    <Modal open={!!invoice} onClose={()=>setInvoiceId("")} title="Purchase invoice">{invoice && <Invoice order={invoice}/>}</Modal>
  </section>;
}
