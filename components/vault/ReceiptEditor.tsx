import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { blankItem, categories, parseReceipt, receiptSchema, stores, toVaultOrder, type ReceiptDraft } from "@/lib/parser";

const control = "mt-1 block w-full min-w-0 rounded-lg border border-current/30 bg-cq-bg p-2 text-sm text-cq-text";
function Field({ label, flagged, children }: { label: string; flagged?: boolean; children: ReactNode }) {
  return <label className={"block min-w-0 text-xs " + (flagged ? "text-cq-amber" : "text-cq-muted")}>{label}{flagged && " · Confirm"}{children}</label>;
}

export function ReceiptEditor() {
  const samples = useCartIQStore(s => s.receiptSamples);
  const addOrder = useCartIQStore(s => s.addOrder);
  const close = useCartIQStore(s => s.closeReceiptDrawer);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [flags, setFlags] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  if (!draft) return <div className="space-y-4">
    <div role="tablist" aria-label="Receipt input"><button type="button" role="tab" aria-selected="true" id="paste-tab" aria-controls="paste-panel" className="border-b-2 border-cq-text px-2 py-1 text-sm font-semibold">Paste</button></div>
    <div role="tabpanel" id="paste-panel" aria-labelledby="paste-tab"><label className="block text-sm font-semibold">Receipt text
      <textarea autoComplete="off" className={control} rows={9} value={text} onChange={e => setText(e.target.value)} placeholder="Paste your order confirmation or invoice here" />
    </label></div>
    <p className="text-xs text-cq-muted">Load a sample receipt</p>
    <div className="flex flex-wrap gap-2">{samples.map(s => <Pill key={s.id} onClick={() => setText(s.text)}>{s.store}</Pill>)}</div>
    <Button variant="primary" disabled={!text.trim()} onClick={() => {
      const result = parseReceipt(text); setDraft(result.draft); setFlags(result.flags); setMessage("");
    }}>Preview receipt</Button>
  </div>;
  const current = draft;
  function change(key: Exclude<keyof ReceiptDraft,"items">, value: string) {
    setDraft({...current, [key]:value}); setFlags(flags.filter(f => f !== key));
  }
  function input(key: Exclude<keyof ReceiptDraft,"items">, label: string, type = "text") {
    return <Field label={label} flagged={flags.includes(key)}><input className={control} type={type} value={current[key]} onChange={e => change(key,e.target.value)} /></Field>;
  }
  function select(key: "store" | "category" | "cadence", label: string, values: readonly string[]) {
    return <Field label={label} flagged={flags.includes(key)}><select className={control} value={current[key]} onChange={e => change(key,e.target.value)}>
      <option value="">{key === "cadence" ? "One-time purchase" : "Choose…"}</option>{values.map(v => <option key={v}>{v}</option>)}
    </select></Field>;
  }
  return <form className="space-y-5 tabular" noValidate onSubmit={e => {
    e.preventDefault();
    const result = receiptSchema.safeParse(current);
    if (!result.success) {
      setFlags(result.error.issues.map(i => i.path.join("."))); setMessage("Complete the highlighted fields before saving."); return;
    }
    addOrder(toVaultOrder(current, crypto.randomUUID()));
    close(); toast({title:"Receipt saved to Vault", description:current.store + " · " + current.orderNo, tone:"success"});
  }}>
    <h3 className="font-semibold">Review receipt</h3>
    <div className="grid grid-cols-2 gap-3">{select("store","Store",stores)}{input("orderNo","Order number")}{input("orderDate","Order date","date")}{select("category","Category",categories)}</div>
    <fieldset className="space-y-3"><legend className="mb-2 font-semibold">Items</legend>{current.items.map((item,index) => <div key={index} className="grid grid-cols-2 gap-2 rounded-xl border border-cq-border p-3">
      {(["name","variant","qty","unitPrice"] as const).map(key => {
        const path = "items."+index+"."+key;
        return <Field key={key} label={{name:"Item name",variant:"Variant",qty:"Quantity",unitPrice:"Unit price (INR)"}[key]} flagged={flags.includes(path)}>
          <input className={control} value={item[key]} onChange={e => {
            setDraft({...current, items:current.items.map((v,i) => i === index ? {...v,[key]:e.target.value} : v)});
            setFlags(flags.filter(f => f !== path));
          }} />
        </Field>;
      })}
      {current.items.length>1 && <Button size="sm" onClick={() => {
        const items = current.items.filter((_,i) => i!==index);
        setDraft({...current,items}); setFlags(flags.flatMap(f => {
          const parts = f.split(".");
          if (parts[0]!=="items") return [f];
          const n = Number(parts[1]);
          return n===index ? [] : ["items."+ (n>index ? n-1 : n)+"."+parts[2]];
        }));
      }}>Remove item</Button>}
    </div>)}<Button size="sm" onClick={() => setDraft({...current,items:[...current.items,blankItem()]})}>Add item</Button></fieldset>
    <div className="grid grid-cols-2 gap-3">{input("total","Order total (INR)")}{input("returnDays","Return days")}{input("months","Warranty months")}{input("serial","Serial / IMEI")}{select("cadence","Billing",["monthly","yearly"])}</div>
    {message && <p role="alert" className="text-sm text-cq-amber">{message}</p>}
    <div className="flex justify-between gap-2"><Button onClick={() => setDraft(null)}>Back to paste</Button><Button variant="primary" type="submit">Save to Vault</Button></div>
  </form>;
}
