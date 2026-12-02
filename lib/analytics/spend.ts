import { differenceInCalendarDays } from "date-fns";
import { parseDateSafe } from "@/lib/dates";
import type { Category, Order } from "@/lib/types";

export type SpendPeriod = "month" | "3m" | "all";

export interface CategorySpendItem {
  category: Category;
  amount: number;
  sharePct: number;
  orderCount: number;
}

export interface SpendSparkPoint {
  label: string;
  amount: number;
}

export interface SpendSummary {
  totalSpend: number;
  previousPeriodSpend: number;
  deltaPct: number | null;
  categories: CategorySpendItem[];
  sparkline: SpendSparkPoint[];
  orderCount: number;
}

const ORDERED_CATEGORIES: Category[] = [
  "Electronics",
  "Fashion",
  "Groceries",
  "Subscriptions",
  "Home",
  "Other",
];

function filterByDaySpan(
  orders: Order[],
  minDaysAgo: number,
  maxDaysAgo: number,
  anchorDate: Date
): Order[] {
  return orders.filter((order) => {
    const dt = parseDateSafe(order.orderDate);
    if (!dt) return false;
    const daysAgo = differenceInCalendarDays(anchorDate, dt);
    return daysAgo >= minDaysAgo && daysAgo <= maxDaysAgo;
  });
}

export function computeSpendSummary(
  orders: Order[],
  period: SpendPeriod = "month",
  anchorDate: Date = new Date()
): SpendSummary {
  let scoped: Order[] = orders;
  let prevScoped: Order[] = [];

  if (period === "month") {
    scoped = filterByDaySpan(orders, 0, 29, anchorDate);
    prevScoped = filterByDaySpan(orders, 30, 59, anchorDate);
  } else if (period === "3m") {
    scoped = filterByDaySpan(orders, 0, 89, anchorDate);
    prevScoped = filterByDaySpan(orders, 90, 179, anchorDate);
  }

  const totalSpend = scoped.reduce((sum, o) => sum + o.total, 0);
  const previousPeriodSpend = prevScoped.reduce((sum, o) => sum + o.total, 0);
  const deltaPct =
    period === "all" || previousPeriodSpend <= 0
      ? null
      : Number(
          (
            ((totalSpend - previousPeriodSpend) / previousPeriodSpend) *
            100
          ).toFixed(1)
        );

  const byCat = new Map<Category, { amount: number; count: number }>();
  for (const cat of ORDERED_CATEGORIES) {
    byCat.set(cat, { amount: 0, count: 0 });
  }

  for (const order of scoped) {
    const entry = byCat.get(order.category) ?? { amount: 0, count: 0 };
    entry.amount += order.total;
    entry.count += 1;
    byCat.set(order.category, entry);
  }

  const categories: CategorySpendItem[] = ORDERED_CATEGORIES.map((cat) => {
    const entry = byCat.get(cat) ?? { amount: 0, count: 0 };
    return {
      category: cat,
      amount: entry.amount,
      sharePct:
        totalSpend > 0 ? Math.round((entry.amount / totalSpend) * 100) : 0,
      orderCount: entry.count,
    };
  }).filter((c) => c.amount > 0);

  // 6-bucket sparkline over trailing 30 days (5 days per bucket)
  const sparkline: SpendSparkPoint[] = [];
  for (let b = 5; b >= 0; b -= 1) {
    const start = b * 5;
    const end = start + 4;
    const bucketSpend = filterByDaySpan(orders, start, end, anchorDate).reduce(
      (sum, o) => sum + o.total,
      0
    );
    sparkline.push({
      label: `-${start}d`,
      amount: bucketSpend,
    });
  }

  return {
    totalSpend,
    previousPeriodSpend,
    deltaPct,
    categories,
    sparkline,
    orderCount: scoped.length,
  };
}
