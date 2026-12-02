import { differenceInCalendarDays } from "date-fns";
import {
  getCountdownStatus,
  parseDateSafe,
  toLocalISODate,
  type CountdownStatus,
} from "@/lib/dates";
import { formatINR } from "@/lib/format";
import type { Order } from "@/lib/types";

export interface ReturnWatchItem {
  order: Order;
  countdown: CountdownStatus;
  urgent: boolean;
}

export interface RefundWatchItem {
  order: Order;
  status: "pending" | "credited";
  amount: number;
  isOverdue: boolean;
  overdueDays: number;
  stepIndex: 0 | 1 | 2; // 0: Initiated, 1: In transit / Processing, 2: Credited
}

export function getSortedReturnWatchlist(
  orders: Order[],
  anchorDate: Date = new Date()
): ReturnWatchItem[] {
  const items: ReturnWatchItem[] = [];

  for (const order of orders) {
    if (!order.returnDeadline) continue;
    if (
      order.refund?.status === "pending" ||
      order.refund?.status === "credited"
    ) {
      continue;
    }

    const countdown = getCountdownStatus(order.returnDeadline, anchorDate);
    // Include active windows plus recently closed (within 14 days) for visibility
    if (countdown.hoursLeft > -14 * 24) {
      items.push({
        order,
        countdown,
        urgent: countdown.hoursLeft > 0 && countdown.hoursLeft <= 72,
      });
    }
  }

  return items.sort((a, b) => {
    const aActive = a.countdown.hoursLeft > 0;
    const bActive = b.countdown.hoursLeft > 0;
    if (aActive && !bActive) return -1;
    if (!aActive && bActive) return 1;
    if (aActive && bActive) return a.countdown.hoursLeft - b.countdown.hoursLeft;
    return b.countdown.hoursLeft - a.countdown.hoursLeft;
  });
}

export function evaluateRefundItem(
  order: Order,
  anchorDate: Date = new Date()
): RefundWatchItem | null {
  const refund = order.refund;
  if (!refund || refund.status === "none") return null;

  const todayIso = toLocalISODate(anchorDate);
  const expected = refund.expectedBy;
  const isOverdue =
    refund.status === "pending" && Boolean(expected && expected < todayIso);

  let overdueDays = 0;
  if (isOverdue && expected) {
    const expDate = parseDateSafe(expected);
    if (expDate) {
      overdueDays = Math.max(1, differenceInCalendarDays(anchorDate, expDate));
    }
  }

  let stepIndex: 0 | 1 | 2 = 0;
  if (refund.status === "credited") {
    stepIndex = 2;
  } else if (refund.initiatedOn) {
    const initDate = parseDateSafe(refund.initiatedOn);
    const elapsedDays = initDate
      ? differenceInCalendarDays(anchorDate, initDate)
      : 0;
    stepIndex = elapsedDays >= 2 ? 1 : 0;
  }

  return {
    order,
    status: refund.status,
    amount: refund.amount,
    isOverdue,
    overdueDays,
    stepIndex,
  };
}

export function buildRefundNudgeMessage(order: Order): string {
  const itemName = order.items[0]?.name ?? "order item";
  const amount = formatINR(order.refund?.amount ?? order.total);
  const expected = order.refund?.expectedBy ?? "the committed SLA date";
  const initiated = order.refund?.initiatedOn ?? order.orderDate;

  return [
    `Hi ${order.store} Support,`,
    `My refund of ${amount} for Order #${order.orderNo} (${itemName}) was initiated on ${initiated} with an expected credit date of ${expected}.`,
    `It has not been credited yet and is now overdue. Please escalate this to your payments team and share the UTR / ARN reference.`,
  ].join("\n\n");
}
