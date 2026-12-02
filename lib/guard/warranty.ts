import { differenceInCalendarDays } from "date-fns";
import { parseDateSafe } from "@/lib/dates";
import type { Order } from "@/lib/types";

export type WarrantyHealthStatus = "healthy" | "expiring" | "expired";

export interface EvaluatedWarranty {
  order: Order;
  months: number;
  serial?: string;
  startsOn: string;
  expiresOn: string;
  daysLeft: number;
  totalDays: number;
  percentRemaining: number;
  status: WarrantyHealthStatus;
  remainingLabel: string;
}

export function evaluateWarranty(
  order: Order,
  anchorDate: Date = new Date()
): EvaluatedWarranty | null {
  const warranty = order.warranty;
  if (!warranty) return null;

  const starts = parseDateSafe(warranty.startsOn) ?? anchorDate;
  const expires = parseDateSafe(warranty.expiresOn) ?? anchorDate;
  const totalDays = Math.max(1, differenceInCalendarDays(expires, starts));
  const daysLeft = differenceInCalendarDays(expires, anchorDate);
  const percentRemaining = Math.max(
    0,
    Math.min(100, Math.round((daysLeft / totalDays) * 100))
  );

  let status: WarrantyHealthStatus = "healthy";
  if (daysLeft <= 0) {
    status = "expired";
  } else if (daysLeft < 30) {
    status = "expiring";
  }

  let remainingLabel = "";
  if (daysLeft <= 0) {
    remainingLabel = `Expired ${Math.abs(daysLeft)}d ago`;
  } else if (daysLeft >= 45) {
    const monthsLeft = Math.max(1, Math.round(daysLeft / 30));
    remainingLabel = `${monthsLeft} month${monthsLeft === 1 ? "" : "s"} left of ${warranty.months}-month warranty`;
  } else {
    remainingLabel = `${daysLeft} day${daysLeft === 1 ? "" : "s"} left of ${warranty.months}-month warranty`;
  }

  return {
    order,
    months: warranty.months,
    serial: warranty.serial,
    startsOn: warranty.startsOn,
    expiresOn: warranty.expiresOn,
    daysLeft,
    totalDays,
    percentRemaining,
    status,
    remainingLabel,
  };
}
