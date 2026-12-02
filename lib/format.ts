import type { Store } from "./types";

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrDecimalFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("en-IN");

export function formatINR(
  amount: number,
  options?: { compact?: boolean; decimals?: boolean }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (options?.compact && Math.abs(safe) >= 100000) {
    const lakhs = safe / 100000;
    return `₹${lakhs.toFixed(lakhs >= 10 ? 1 : 2)}L`;
  }
  if (options?.compact && Math.abs(safe) >= 1000) {
    const thousands = safe / 1000;
    return `₹${thousands.toFixed(thousands >= 10 ? 0 : 1)}k`;
  }
  const formatted = options?.decimals
    ? inrDecimalFormatter.format(safe)
    : inrFormatter.format(Math.round(safe));
  // Normalize any non-breaking or extra whitespace inserted by ICU around the symbol
  return formatted.replace(/\s+/g, "");
}

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

export function formatPercent(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(decimals)}%`;
}

export interface StoreMeta {
  code: string;
  shortName: string;
  domain: string;
}

const STORE_META: Record<Store, StoreMeta> = {
  "Amazon India": { code: "AZ", shortName: "Amazon", domain: "amazon.in" },
  Flipkart: { code: "FK", shortName: "Flipkart", domain: "flipkart.com" },
  Croma: { code: "CR", shortName: "Croma", domain: "croma.com" },
  "Reliance Digital": {
    code: "RD",
    shortName: "Reliance",
    domain: "reliancedigital.in",
  },
  Myntra: { code: "MY", shortName: "Myntra", domain: "myntra.com" },
  Blinkit: { code: "BL", shortName: "Blinkit", domain: "blinkit.com" },
  "Swiggy Instamart": {
    code: "SI",
    shortName: "Instamart",
    domain: "swiggy.com",
  },
  Zepto: { code: "ZP", shortName: "Zepto", domain: "zeptonow.com" },
  Netflix: { code: "NF", shortName: "Netflix", domain: "netflix.com" },
  Spotify: { code: "SP", shortName: "Spotify", domain: "spotify.com" },
  Other: { code: "OT", shortName: "Other", domain: "" },
};

export function getStoreMeta(store: Store): StoreMeta {
  return STORE_META[store] ?? STORE_META.Other;
}
