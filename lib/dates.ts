import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInHours,
  format,
  isValid,
  parseISO,
  startOfDay,
  subDays,
} from "date-fns";

export function toLocalISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function parseDateSafe(input: string | null | undefined): Date | null {
  if (!input) return null;
  const parsed = parseISO(input);
  if (isValid(parsed)) return parsed;
  const fallback = new Date(input);
  return isValid(fallback) ? fallback : null;
}

export function daysAgoISO(days: number, anchor: Date = new Date()): string {
  return toLocalISODate(subDays(startOfDay(anchor), days));
}

export function daysFromNowISO(days: number, anchor: Date = new Date()): string {
  return toLocalISODate(addDays(startOfDay(anchor), days));
}

export function hoursFromNowISO(hours: number, anchor: Date = new Date()): string {
  return new Date(anchor.getTime() + hours * 3600 * 1000).toISOString();
}

export function addDaysToISO(iso: string, days: number): string {
  const d = parseDateSafe(iso) ?? new Date();
  return toLocalISODate(addDays(d, days));
}

export function addMonthsToISO(iso: string, months: number): string {
  const d = parseDateSafe(iso) ?? new Date();
  return toLocalISODate(addMonths(d, months));
}

export function formatShortDate(iso: string): string {
  const d = parseDateSafe(iso);
  if (!d) return iso;
  return format(d, "dd MMM yyyy");
}

export function formatAxisDate(iso: string): string {
  const d = parseDateSafe(iso);
  if (!d) return iso;
  return format(d, "d MMM");
}

export function formatRelativeTime(
  iso: string,
  anchor: Date = new Date()
): string {
  const d = parseDateSafe(iso);
  if (!d) return "";
  const hours = differenceInHours(anchor, d);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  const days = differenceInCalendarDays(anchor, d);
  if (days === 1) return "1d ago";
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export type CountdownTier = "none" | "neutral" | "warn" | "urgent" | "overdue";

export interface CountdownStatus {
  tier: CountdownTier;
  label: string;
  hoursLeft: number;
}

export function getCountdownStatus(
  deadlineIso: string | null | undefined,
  anchor: Date = new Date(),
  prefix = "Closes in"
): CountdownStatus {
  if (!deadlineIso) {
    return { tier: "none", label: "No return window", hoursLeft: 0 };
  }
  const parsed = parseDateSafe(deadlineIso);
  if (!parsed) {
    return { tier: "none", label: "No return window", hoursLeft: 0 };
  }

  // If deadline is a date-only string (YYYY-MM-DD), treat end of that calendar day as deadline
  const target =
    deadlineIso.length === 10
      ? new Date(
          parsed.getFullYear(),
          parsed.getMonth(),
          parsed.getDate(),
          23,
          59,
          59
        )
      : parsed;

  const hoursLeft = Math.ceil((target.getTime() - anchor.getTime()) / 3600000);

  if (hoursLeft <= 0) {
    const overdueDays = Math.max(1, Math.ceil(Math.abs(hoursLeft) / 24));
    return {
      tier: "overdue",
      label: hoursLeft === 0 ? "Closed today" : `Closed ${overdueDays}d ago`,
      hoursLeft,
    };
  }

  if (hoursLeft <= 24) {
    return {
      tier: "urgent",
      label: `${prefix} ${hoursLeft}h`,
      hoursLeft,
    };
  }

  if (hoursLeft <= 72) {
    return {
      tier: "warn",
      label: `${prefix} ${hoursLeft}h`,
      hoursLeft,
    };
  }

  const days = Math.ceil(hoursLeft / 24);
  return {
    tier: "neutral",
    label: `${prefix} ${days}d`,
    hoursLeft,
  };
}
