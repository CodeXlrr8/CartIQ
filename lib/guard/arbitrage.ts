import {
  getCountdownStatus,
  toLocalISODate,
  parseDateSafe,
  type CountdownStatus,
} from "@/lib/dates";
import type { GuardWatch, Order } from "@/lib/types";

export interface EvaluatedArbitrage {
  watch: GuardWatch;
  order: Order;
  itemName: string;
  variantLabel?: string;
  productId?: string;
  variantId?: string;
  eligible: boolean;
  activeAlert: boolean;
  savings: number;
  pctDrop: number;
  returnCountdown: CountdownStatus;
}

export function withinReturnWindow(deadline: string | null, now: Date): boolean {
  if (!deadline) return false;
  if (deadline.length === 10) return toLocalISODate(now) <= deadline;
  const end = parseDateSafe(deadline);
  return end !== null && now.getTime() <= end.getTime();
}

/**
 * Post-Guard arbitrage rule:
 * `eligible = today <= monitorUntil && today <= returnDeadline && livePrice < paidPrice`
 * `savings = paidPrice - livePrice`
 */
export function evaluateArbitrageWatch(
  watch: GuardWatch,
  order: Order | undefined,
  anchorDate: Date = new Date()
): EvaluatedArbitrage | null {
  if (!order) return null;
  const item = order.items[watch.itemIndex];
  if (!item) return null;

  const todayIso = toLocalISODate(anchorDate);
  const withinMonitor = todayIso <= watch.monitorUntil;
  const returnCountdown = getCountdownStatus(order.returnDeadline, anchorDate);
  const withinReturn =
    withinReturnWindow(order.returnDeadline, anchorDate);
  const hasDrop = watch.livePrice < watch.paidPrice;

  const eligible = withinMonitor && withinReturn && hasDrop;
  const activeAlert = eligible && !watch.dismissed;
  const savings = Math.max(0, watch.paidPrice - watch.livePrice);
  const pctDrop =
    watch.paidPrice > 0
      ? Number(((savings / watch.paidPrice) * 100).toFixed(1))
      : 0;

  return {
    watch,
    order,
    itemName: item.name,
    variantLabel: item.variant,
    productId: item.productId,
    variantId: item.variantId,
    eligible,
    activeAlert,
    savings,
    pctDrop,
    returnCountdown,
  };
}

export function partitionArbitrageWatches(
  watches: GuardWatch[],
  orders: Order[],
  anchorDate: Date = new Date()
): {
  activeAlerts: EvaluatedArbitrage[];
  monitoring: EvaluatedArbitrage[];
} {
  const orderMap = new Map<string, Order>();
  for (const order of orders) {
    orderMap.set(order.id, order);
  }

  const activeAlerts: EvaluatedArbitrage[] = [];
  const monitoring: EvaluatedArbitrage[] = [];
  const todayIso = toLocalISODate(anchorDate);

  for (const watch of watches) {
    if (watch.dismissed) continue;
    const evaluated = evaluateArbitrageWatch(
      watch,
      orderMap.get(watch.orderId),
      anchorDate
    );
    if (!evaluated) continue;

    if (evaluated.activeAlert) {
      activeAlerts.push(evaluated);
    } else if (
      todayIso <= watch.monitorUntil &&
      withinReturnWindow(evaluated.order.returnDeadline, anchorDate)
    ) {
      monitoring.push(evaluated);
    }
  }

  return { activeAlerts, monitoring };
}
