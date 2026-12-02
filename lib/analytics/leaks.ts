import { differenceInCalendarDays } from "date-fns";
import { parseDateSafe } from "@/lib/dates";
import type { Order, Store } from "@/lib/types";

export interface DuplicateOrderLeak {
  id: string;
  itemName: string;
  variant?: string;
  orders: Order[];
  stores: Store[];
  daysApart: number;
  potentialSavings: number;
}

export interface RecurringSubscriptionLeak {
  id: string;
  name: string;
  store: Store;
  cadence: "monthly" | "yearly";
  unitCost: number;
  annualizedCost: number;
  lastCharged: string;
  orderId: string;
}

export interface SpendLeaksSummary {
  duplicates: DuplicateOrderLeak[];
  subscriptions: RecurringSubscriptionLeak[];
  totalAnnualizedSubscriptions: number;
  totalDuplicateSpend: number;
}

function normalizeItemSignature(name: string, variant?: string): string {
  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const cleanVar = (variant ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${cleanName}::${cleanVar}`;
}

/**
 * Detects duplicate orders (same normalized item & variant within `windowDays`,
 * default 7 days) and recurring subscriptions (annualized cost).
 */
export function detectSpendLeaks(
  orders: Order[],
  windowDays = 7
): SpendLeaksSummary {
  // 1. Duplicate orders
  const occurrences = new Map<
    string,
    Array<{ order: Order; unitPrice: number; itemName: string; variant?: string }>
  >();

  for (const order of orders) {
    for (const item of order.items) {
      const sig = normalizeItemSignature(item.name, item.variant);
      const list = occurrences.get(sig) ?? [];
      list.push({
        order,
        unitPrice: item.unitPrice,
        itemName: item.name,
        variant: item.variant,
      });
      occurrences.set(sig, list);
    }
  }

  const duplicates: DuplicateOrderLeak[] = [];
  for (const [sig, list] of occurrences.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) =>
      a.order.orderDate.localeCompare(b.order.orderDate)
    );

    for (let i = 0; i < sorted.length - 1; i += 1) {
      const first = sorted[i];
      const second = sorted[i + 1];
      if (first.order.id === second.order.id) continue;
      const d1 = parseDateSafe(first.order.orderDate);
      const d2 = parseDateSafe(second.order.orderDate);
      if (!d1 || !d2) continue;
      const daysApart = Math.abs(differenceInCalendarDays(d2, d1));
      if (daysApart <= windowDays) {
        duplicates.push({
          id: `dup-${sig}-${first.order.id}-${second.order.id}`,
          itemName: second.itemName,
          variant: second.variant,
          orders: [second.order, first.order],
          stores: Array.from(new Set([first.order.store, second.order.store])),
          daysApart,
          potentialSavings: Math.min(first.unitPrice, second.unitPrice),
        });
      }
    }
  }

  // 2. Recurring subscriptions (explicit `recurring` flag OR same merchant ~monthly pattern)
  const subByKey = new Map<string, RecurringSubscriptionLeak>();

  // Detect inferred monthly cadence merchants
  const byStore = new Map<Store, Order[]>();
  for (const order of orders) {
    const arr = byStore.get(order.store) ?? [];
    arr.push(order);
    byStore.set(order.store, arr);
  }
  const inferredRecurringOrderIds = new Set<string>();
  for (const [store, storeOrders] of byStore.entries()) {
    if (store === "Other" || storeOrders.length < 2) continue;
    const sorted = [...storeOrders].sort((a, b) =>
      a.orderDate.localeCompare(b.orderDate)
    );
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      if (prev.total !== curr.total) continue;
      const d1 = parseDateSafe(prev.orderDate);
      const d2 = parseDateSafe(curr.orderDate);
      if (!d1 || !d2) continue;
      const diff = differenceInCalendarDays(d2, d1);
      if (diff >= 25 && diff <= 35) {
        inferredRecurringOrderIds.add(curr.id);
      }
    }
  }

  for (const order of orders) {
    const isRecurring =
      Boolean(order.recurring) || inferredRecurringOrderIds.has(order.id);
    if (!isRecurring) continue;

    const cadence = order.recurring?.cadence ?? "monthly";
    const name = order.items[0]?.name ?? order.store;
    const key = `${order.store}::${name.toLowerCase()}`;
    const existing = subByKey.get(key);
    if (existing && existing.lastCharged >= order.orderDate) continue;

    const annualizedCost =
      cadence === "yearly" ? order.total : order.total * 12;

    subByKey.set(key, {
      id: `sub-${order.id}`,
      name,
      store: order.store,
      cadence,
      unitCost: order.total,
      annualizedCost,
      lastCharged: order.orderDate,
      orderId: order.id,
    });
  }

  const subscriptions = Array.from(subByKey.values()).sort(
    (a, b) => b.annualizedCost - a.annualizedCost
  );

  const totalAnnualizedSubscriptions = subscriptions.reduce(
    (sum, s) => sum + s.annualizedCost,
    0
  );
  const totalDuplicateSpend = duplicates.reduce(
    (sum, d) => sum + d.potentialSavings,
    0
  );

  return {
    duplicates,
    subscriptions,
    totalAnnualizedSubscriptions,
    totalDuplicateSpend,
  };
}
