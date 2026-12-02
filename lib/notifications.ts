import { differenceInCalendarDays } from "date-fns";
import { evaluateArbitrageWatch } from "@/lib/guard/arbitrage";
import { formatINR } from "@/lib/format";
import { getCountdownStatus, parseDateSafe, toLocalISODate } from "@/lib/dates";
import type {
  AppNotification,
  GuardWatch,
  Order,
  PriceAlert,
  Product,
  StoreOffersByProduct,
} from "@/lib/types";

export interface NotificationDeriveInput {
  orders: Order[];
  guardWatches: GuardWatch[];
  priceAlerts: PriceAlert[];
  products: Product[];
  storeOffers: StoreOffersByProduct;
  readNotificationIds: string[];
}

function normalizeItemKey(name: string, variant?: string): string {
  return `${name}::${variant ?? ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function deriveNotifications(
  input: NotificationDeriveInput,
  anchorDate: Date = new Date()
): AppNotification[] {
  const readSet = new Set(input.readNotificationIds);
  const todayIso = toLocalISODate(anchorDate);
  const notifications: AppNotification[] = [];

  // 1. Active post-buy price-drop arbitrage
  for (const watch of input.guardWatches) {
    if (watch.dismissed) continue;
    const order = input.orders.find((o) => o.id === watch.orderId);
    if (!order) continue;
    const item = order.items[watch.itemIndex];
    if (!item) continue;

    const alert = evaluateArbitrageWatch(watch,order,anchorDate);
    if (alert?.activeAlert) {
      const diff = alert.savings;
      const id = `notif-drop-${watch.orderId}-${watch.itemIndex}`;
      notifications.push({
        id,
        kind: "price-drop",
        title: `Price dropped ${formatINR(diff)} after purchase`,
        body: `${item.name} is now ${formatINR(watch.livePrice)} (you paid ${formatINR(watch.paidPrice)}). Return window still open.`,
        severity: "critical",
        createdAt: watch.lastChecked || order.orderDate,
        read: readSet.has(id),
        href: "/post-guard#arbitrage",
      });
    }
  }

  // 2. Overdue refunds
  for (const order of input.orders) {
    if (
      order.refund?.status === "pending" &&
      order.refund.expectedBy &&
      order.refund.expectedBy < todayIso
    ) {
      const id = `notif-refund-${order.id}`;
      const expectedDate = parseDateSafe(order.refund.expectedBy);
      const overdueDays = expectedDate
        ? Math.max(1, differenceInCalendarDays(anchorDate, expectedDate))
        : 1;
      notifications.push({
        id,
        kind: "refund-overdue",
        title: `Overdue refund (${overdueDays}d late)`,
        body: `${formatINR(order.refund.amount)} from ${order.store} (${order.orderNo}) was expected by ${order.refund.expectedBy}.`,
        severity: "critical",
        createdAt: order.refund.expectedBy,
        read: readSet.has(id),
        href: "/post-guard#refunds",
      });
    }
  }

  // 3. Return windows closing within 72h
  for (const order of input.orders) {
    if (!order.returnDeadline || order.refund?.status === "pending" || order.refund?.status === "credited") {
      continue;
    }
    const status = getCountdownStatus(order.returnDeadline, anchorDate);
    if (status.hoursLeft > 0 && status.hoursLeft <= 72) {
      const id = `notif-return-${order.id}`;
      const firstItem = order.items[0]?.name ?? order.orderNo;
      notifications.push({
        id,
        kind: "return-closing",
        title: `Return window closing (${status.hoursLeft}h left)`,
        body: `${firstItem} from ${order.store} can only be returned within ${status.hoursLeft} hours.`,
        severity: status.hoursLeft <= 24 ? "critical" : "warn",
        createdAt: order.orderDate,
        read: readSet.has(id),
        href: "/post-guard#returns",
      });
    }
  }

  // 4. Warranties expiring within 30 days
  for (const order of input.orders) {
    if (!order.warranty) continue;
    const expiry = parseDateSafe(order.warranty.expiresOn);
    if (!expiry) continue;
    const daysLeft = differenceInCalendarDays(expiry, anchorDate);
    if (daysLeft > 0 && daysLeft < 30) {
      const id = `notif-warranty-${order.id}`;
      const firstItem = order.items[0]?.name ?? order.orderNo;
      notifications.push({
        id,
        kind: "warranty-expiring",
        title: `Warranty expiring in ${daysLeft}d`,
        body: `${firstItem} (${order.store}) coverage expires on ${order.warranty.expiresOn}.`,
        severity: "warn",
        createdAt: order.orderDate,
        read: readSet.has(id),
        href: "/post-guard#warranty",
      });
    }
  }

  // 5. Target price alert hits
  for (const alert of input.priceAlerts) {
    const offers = (input.storeOffers[alert.productId] ?? []).filter(
      (o) =>
        o.variantId === alert.variantId &&
        o.inStock &&
        (!alert.store || o.store === alert.store)
    );
    const bestPrice =
      offers.length > 0 ? Math.min(...offers.map((o) => o.price)) : Infinity;
    const isHit = Boolean(alert.triggeredAt) || bestPrice <= alert.targetPrice;
    if (isHit) {
      const product = input.products.find((p) => p.id === alert.productId);
      const id = `notif-alert-${alert.id}`;
      notifications.push({
        id,
        kind: "target-hit",
        title: `Target price hit: ${product?.title ?? alert.productId}`,
        body: `Now available at or below your ${formatINR(alert.targetPrice)} target.`,
        severity: "info",
        createdAt: alert.triggeredAt ?? alert.createdAt,
        read: readSet.has(id),
        href: `/pre-check?product=${encodeURIComponent(alert.productId)}&variant=${encodeURIComponent(alert.variantId)}`,
      });
    }
  }

  // 6. Duplicate orders within 7 days across stores
  const seenItems: Array<{ key: string; order: Order }> = [];
  let duplicateFound: { name: string; stores: string; date: string } | null = null;
  for (const order of input.orders) {
    for (const item of order.items) {
      const key = normalizeItemKey(item.name, item.variant);
      const match = seenItems.find((prev) => {
        if (prev.key !== key || prev.order.id === order.id) return false;
        const d1 = parseDateSafe(prev.order.orderDate);
        const d2 = parseDateSafe(order.orderDate);
        if (!d1 || !d2) return false;
        return Math.abs(differenceInCalendarDays(d1, d2)) <= 7;
      });
      if (match && !duplicateFound) {
        duplicateFound = {
          name: item.name,
          stores: `${match.order.store} & ${order.store}`,
          date: order.orderDate,
        };
      }
      seenItems.push({ key, order });
    }
  }
  if (duplicateFound) {
    const id = "notif-leak-duplicate";
    notifications.push({
      id,
      kind: "leak",
      title: "Duplicate order detected",
      body: `${duplicateFound.name} was ordered twice within 7 days (${duplicateFound.stores}).`,
      severity: "warn",
      createdAt: duplicateFound.date,
      read: readSet.has(id),
      href: "/#leaks",
    });
  }

  const severityRank: Record<AppNotification["severity"], number> = {
    critical: 0,
    warn: 1,
    info: 2,
  };

  return notifications.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity]
  );
}
