import type { Store } from "./types";

export class LookupError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const domains = new Map<string, Store>([
  ["amazon.in", "Amazon India"], ["www.amazon.in", "Amazon India"],
  ["flipkart.com", "Flipkart"], ["www.flipkart.com", "Flipkart"],
  ["croma.com", "Croma"], ["www.croma.com", "Croma"],
  ["amzn.in", "Amazon India"], ["a.co", "Amazon India"], ["dl.flipkart.com", "Flipkart"],
]);
const shortHosts = new Set(["amzn.in","a.co","dl.flipkart.com"]);

export function supportedUrl(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { throw new LookupError("Enter a full product URL or search by title."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.port || !domains.has(url.hostname)) {
    throw new LookupError("Use an Amazon India, Flipkart or Croma product link, or search by title.");
  }
  return url;
}

export interface ResolvedProduct { store: Store; productId: string; title: string; slug: string }

export function parseProductUrl(input: string): ResolvedProduct {
  const url = supportedUrl(input);
  const store = domains.get(url.hostname)!;
  let parts: string[];
  try { parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); }
  catch { throw new LookupError("The product URL contains invalid characters."); }
  const marker = parts.findIndex(p => p === (store==="Amazon India" ? "dp" : "p"));
  let id = "", slug = "";
  if (store==="Amazon India") {
    const asin = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i);
    if (asin) {
      id = asin[1].toUpperCase();
      const i = marker >= 0 ? marker : parts.indexOf("gp");
      slug = parts[i-1] ?? "";
    }
  } else if (store==="Flipkart") {
    id = url.searchParams.get("pid") || (marker>=0 ? parts[marker+1] : "") || "";
    if (!/^[a-z0-9]{5,40}$/i.test(id)) id = "";
    slug = marker>=0 ? parts[marker-1] ?? "" : "";
  } else if (marker>=0 && /^\d+$/.test(parts[marker+1] ?? "")) {
    id = parts[marker+1]; slug = parts[marker-1] ?? "";
  }
  if (!id) throw new LookupError("No product ID found in this link. Try searching by title.");
  return {store,productId:id,slug,title:slug.replace(/[-_+]+/g," ").replace(/\s+/g," ").trim()};
}

export async function resolveProductUrl(input: string, signal?: AbortSignal): Promise<ResolvedProduct> {
  let url = supportedUrl(input);
  const timeout = AbortSignal.timeout(3000);
  const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
  for (let hops=0; shortHosts.has(url.hostname); hops++) {
    // Some Flipkart share URLs already contain the complete listing on dl.flipkart.com.
    if (url.hostname==="dl.flipkart.com" && url.pathname.includes("/p/")) return parseProductUrl(url.href);
    if (hops===3) throw new LookupError("Too many redirects. Paste the full product link instead.");
    const response = await fetch(url,{method:"HEAD", redirect:"manual", signal:deadline, cache:"no-store"});
    const location = response.headers.get("location");
    if (![301,302,303,307,308].includes(response.status) || !location)
      throw new LookupError("Could not expand the short link. Paste the full link or search by title.");
    url = supportedUrl(new URL(location,url).href);
  }
  return parseProductUrl(url.href);
}
