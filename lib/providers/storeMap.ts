import type { Store } from "@/lib/types";

/** Seller names that map onto a known demo store; everything else stays "Other". */
const merchants: [RegExp, Store][] = [
  [/^amazon\b/i, "Amazon India"],
  [/^flipkart\b/i, "Flipkart"],
  [/^croma\b/i, "Croma"],
  [/^reliance digital\b/i, "Reliance Digital"],
  [/^myntra\b/i, "Myntra"],
  [/^blinkit\b/i, "Blinkit"],
  [/^zepto\b/i, "Zepto"],
];

export function mapStore(name: string): Store {
  const seller = name.trim();
  return merchants.find(([pattern]) => pattern.test(seller))?.[1] ?? "Other";
}
