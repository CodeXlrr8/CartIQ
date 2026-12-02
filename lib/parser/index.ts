import { z } from "zod";
import { isValid, parse } from "date-fns";
import { addDaysToISO, addMonthsToISO, toLocalISODate } from "@/lib/dates";
import type { Order } from "@/lib/types";

export const stores = ["Amazon India", "Flipkart", "Croma", "Reliance Digital", "Myntra", "Blinkit", "Swiggy Instamart", "Zepto", "Netflix", "Spotify", "Other"] as const;
export const categories = ["Electronics", "Fashion", "Groceries", "Subscriptions", "Home", "Other"] as const;
const amount = z.string().trim().regex(/^\d+(?:\.\d+)?$/, "Enter an amount").transform(Number).pipe(z.number().nonnegative());
const integer = z.string().trim().regex(/^\d+$/, "Enter a whole number").transform(Number).pipe(z.number().int().nonnegative());
const required = z.string().trim().min(1, "Required");
export const receiptSchema = z.object({
  store: z.enum(stores), orderNo: required, orderDate: z.iso.date(), category: z.enum(categories),
  items: z.array(z.object({ name: required, variant: z.string(), qty: integer.pipe(z.number().positive()), unitPrice: amount })).min(1),
  total: amount, returnDays: integer.pipe(z.number().max(3650)),
  months: z.union([z.literal(""), integer.pipe(z.number().max(1200))]), serial: z.string().trim(),
  cadence: z.enum(["", "monthly", "yearly"]),
});

export interface ReceiptDraft {
  store: string; orderNo: string; orderDate: string; category: string;
  items: { name: string; variant: string; qty: string; unitPrice: string }[];
  total: string; returnDays: string; months: string; serial: string; cadence: string;
}
export const blankItem = () => ({name: "", variant: "", qty: "1", unitPrice: ""});

function receiptDate(text: string) {
  const line = text.split(/\r?\n/).find(s => /^\s*(?:ordered on|(?:order|billing|invoice|purchase)?\s*date)\b/i.test(s));
  const match = (line ?? text).match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\s+[a-z]{3,9}\s+\d{4}|[a-z]{3,9}\s+\d{1,2},?\s+\d{4})\b/i);
  if (!match) return "";
  const value = match[0].replace(",", "").replaceAll("/", "-");
  for (const pattern of ["yyyy-MM-dd", "d-M-yyyy", "d MMM yyyy", "d MMMM yyyy", "MMMM d yyyy", "MMM d yyyy"]) {
    const date = parse(value, pattern, new Date(2000, 0, 1));
    if (isValid(date)) return toLocalISODate(date);
  }
  return "";
}

const totalLabel = /^(?:grand total|order total|amount paid|total paid|total amount|total)\b/i;
const money = /(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)\s*$/i;
function parseItem(line: string): ReceiptDraft["items"][number] | null {
  if (totalLabel.test(line) || /\b(?:fee|charge|tax|discount|subtotal|shipping|delivery)\b/i.test(line)) return null;
  const price = line.match(money);
  const label = line.slice(0, price?.index ?? line.length).replace(/[\s:–-]+$/, "").trim();
  const prefix = label.match(/^(\d+)\s*[x×]\s*(.+)$/i);
  const suffix = label.match(/^(.+?)\s+[x×]\s*(\d+)$/i);
  if (!price && !prefix && !suffix) return null;
  const qty = prefix?.[1] ?? suffix?.[2] ?? "1";
  let name = (prefix?.[2] ?? suffix?.[1] ?? label).trim();
  if (!name) return null;
  const variantPattern = /\b(?:\d+\s*(?:GB|TB)|black|white|blue|grey|gray|silver|graphite|red|green|size\s*:\s*[\w.-]+)\b/gi;
  const group = name.match(/\(([^()]*)\)$/);
  let variant = "";
  if (group && group[1].match(variantPattern)) {
    variant = group[1]; name = name.slice(0, group.index).trim();
  } else {
    variant = (name.match(variantPattern) ?? []).join(", ");
    name = name.replace(variantPattern, "").replace(/[\s,·-]+$/, "").trim();
  }
  // Receipt line amounts are extended totals, including all units.
  const unitPrice = price && Number(qty) > 0 ? String(Number(price[1].replaceAll(",", "")) / Number(qty)) : "";
  return { name, variant, qty, unitPrice };
}

export function parseReceipt(text: string) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const merchantNames = ["amazon", "flipkart", "croma", "reliance digital", "myntra", "blinkit", "instamart", "zepto", "netflix", "spotify"];
  const merchant = merchantNames.findIndex(name => text.toLowerCase().includes(name));
  const store = stores[merchant] ?? "";
  const recurring = /netflix|spotify|auto[- ]?renew/i.test(text);
  const items = lines.map(parseItem).filter(item => item !== null);
  const names = items.map(i => i.name).join(" ");
  let category = "";
  if (recurring) category = "Subscriptions";
  else if (/Blinkit|Instamart|Zepto/.test(store)) category = "Groceries";
  else if (store === "Myntra" || /\b(shirt|jeans|shoes|jacket|dress)\b/i.test(names)) category = "Fashion";
  else if (store === "Croma" || /phone|buds|monitor|laptop|headphone|tablet|watch|camera/i.test(names)) category = "Electronics";
  const defaults: Record<string, number> = { Electronics: store === "Croma" ? 7 : 10, Fashion: store === "Myntra" ? 30 : 15, Groceries: 0, Subscriptions: 0 };
  const explicitDays = text.match(/\breturn within\s+(\d+)\s+days?/i)?.[1] ?? text.match(/\b(\d+)\s+days?\s+(?:return|replacement)\b/i)?.[1];
  const warranty = text.match(/\b(\d+)\s*(months?|years?)\b[^\n.]{0,48}?\bwarranty\b/i);
  const totalLine = lines.find(line => /^grand total\b/i.test(line)) ?? lines.find(line => totalLabel.test(line));
  const draft: ReceiptDraft = {
    store, category, items: items.length ? items : [blankItem()],
    orderNo: text.match(/\b(?:\d{3}-\d{7}-\d{7}|OD\d{15,})\b/i)?.[0] ??
      text.match(/(?:order|receipt|invoice)[ \t]*(?:id\b|no\.?\b|#)[ \t.:#-]*([a-z0-9][a-z0-9/-]*)/i)?.[1] ?? "",
    orderDate: receiptDate(text),
    total: totalLine?.replace(totalLabel, "").match(/^\s*[:=-]?\s*(?:(?:₹|Rs\.?|INR)\s*)?([\d,]+(?:\.\d+)?)\s*$/i)?.[1]?.replaceAll(",", "") ?? "",
    returnDays: explicitDays ?? String(defaults[category] ?? ""),
    months: warranty ? String(Number(warranty[1]) * (/year/i.test(warranty[2]) ? 12 : 1)) : "",
    serial: text.match(/\b(?:serial(?:\s+(?:number|no))?|IMEI(?:\s*[12](?=\s*[:#]))?)\s*[.#:]?\s*[:#]?\s*([a-z0-9][a-z0-9-]{3,})/i)?.[1] ?? "",
    cadence: recurring ? (/annual|yearly/i.test(text) ? "yearly" : "monthly") : "",
  };
  const parsed = receiptSchema.safeParse(draft);
  const flags = parsed.success ? [] : parsed.error.issues.map(issue => issue.path.join("."));
  if (!explicitDays && draft.returnDays) flags.push("returnDays");
  if (!warranty && /\bwarranty\b/i.test(text)) flags.push("months");
  if (!draft.serial && /\b(?:serial|imei)\b/i.test(text)) flags.push("serial");
  return { draft, flags };
}

export function toVaultOrder(draft: ReceiptDraft, id: string): Order {
  const value = receiptSchema.parse(draft);
  return { id, source: "paste", store: value.store, category: value.category,
    orderDate: value.orderDate, orderNo: value.orderNo, total: value.total, items: value.items,
    returnWindowDays: value.returnDays, returnDeadline: value.returnDays ? addDaysToISO(value.orderDate, value.returnDays) : null,
    warranty: value.months ? { months: value.months, serial: value.serial || undefined,
      startsOn: value.orderDate, expiresOn: addMonthsToISO(value.orderDate, value.months) } : undefined,
    recurring: value.cadence ? { cadence: value.cadence } : undefined,
  };
}
