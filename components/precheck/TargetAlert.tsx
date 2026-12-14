import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useCartIQStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { formatINR } from "@/lib/format";
import type { StoreOffer } from "@/lib/types";

export function TargetAlert({productId,title,offer,price,onClose}: {
  productId:string; title:string; offer:StoreOffer; price:number; onClose:()=>void;
}) {
  const [target,setTarget] = useState(String(Math.max(1,Math.round(price*0.95))));
  const add = useCartIQStore(s=>s.addPriceAlert);
  const seller = offer.seller ?? offer.store;
  return <Modal open onClose={onClose} title="Set Target Price Alert" subtitle={title+" · "+seller}>
    <form className="space-y-4 tabular" onSubmit={e=>{
      e.preventDefault();
      if (!Number.isSafeInteger(Number(target)) || Number(target)<1) return;
      add({productId,variantId:offer.variantId,store:offer.store,seller:offer.seller,targetPrice:Number(target)});
      toast({tone:"success",title:"Price alert saved",description:seller+" · "+formatINR(Number(target))}); onClose();
    }}>
      <label className="block text-sm">Target price (INR)<input type="number" min="1" step="1" required
        className="mt-1 block w-full rounded-lg border border-cq-border bg-cq-bg px-3 py-2"
        value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <Button variant="primary" type="submit">Save alert</Button>
    </form>
  </Modal>;
}
