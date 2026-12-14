import type { ListingSnapshot, LiveDetails, ProductResult } from "./types";
import type { StoreOffer } from "@/lib/types";

export interface VariantLookupResult {
  details: LiveDetails;
  offers: (StoreOffer & { netEffective: number })[];
  snapshots?: ListingSnapshot[];
  fetchedAt: string;
  cached?: boolean;
}

const URL_SHAPE_RE =
  /^(?:[\w+.-]+:|\/\/|www\.)|^[\w.-]+\.[a-z]{2,}(?:\/|$)/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns true only when either `q` or `url` has non-empty trimmed content.
 * Prevents invalid `/api/product?q=&mode=live` calls on empty initial loads.
 */
export function hasValidProductLookupQuery(
  params: string | URLSearchParams
): boolean {
  const search =
    typeof params === "string" ? new URLSearchParams(params) : params;
  const q = search.get("q")?.trim() ?? "";
  const url = search.get("url")?.trim() ?? "";
  return q.length > 0 || url.length > 0;
}

/**
 * Builds `/pre-check` query params (`?url=...` or `?q=...`), or null when input is blank.
 */
export function buildPreCheckSearchParams(
  rawInput: string
): URLSearchParams | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const isUrl = URL_SHAPE_RE.test(trimmed);
  const value =
    isUrl && !/^[\w+.-]+:/i.test(trimmed)
      ? "https://" + trimmed.replace(/^\/\//, "")
      : trimmed;
  return new URLSearchParams({ [isUrl ? "url" : "q"]: value });
}

/**
 * Builds `/api/product` query params for live lookup, or null when query is empty.
 */
export function buildPreCheckApiParams(
  rawQuery: string,
  options?: { featured?: boolean }
): URLSearchParams | null {
  const base = buildPreCheckSearchParams(rawQuery);
  if (!base) return null;
  base.set("mode", "live");
  if (options?.featured) base.set("featured", "1");
  return base;
}

function isValidLiveDetails(value: unknown): value is LiveDetails {
  if (!isRecord(value)) return false;
  if (!isRecord(value.product) || !Array.isArray(value.product.variants)) {
    return false;
  }
  if (typeof value.variantKey !== "string") return false;
  if (!isRecord(value.variantTokens)) return false;
  if (!Array.isArray(value.offers)) return false;
  if (!Array.isArray(value.reviews)) return false;
  if (!Array.isArray(value.history)) return false;
  return true;
}

export function isValidProductResult(data: unknown): data is ProductResult {
  if (!isRecord(data)) return false;
  if (data.source !== "live" && data.source !== "demo") return false;
  if (!isRecord(data.product) || typeof data.product.productId !== "string") {
    return false;
  }
  if (typeof data.product.title !== "string") return false;
  if (!Array.isArray(data.offers)) return false;
  if (typeof data.fetchedAt !== "string") return false;
  if (data.details !== undefined && !isValidLiveDetails(data.details)) {
    return false;
  }
  return true;
}

export function isValidVariantResult(
  data: unknown
): data is VariantLookupResult {
  if (!isRecord(data)) return false;
  if (!isValidLiveDetails(data.details)) return false;
  if (!Array.isArray(data.offers)) return false;
  if (typeof data.fetchedAt !== "string") return false;
  return true;
}

export function formatApiErrorMessage(
  status: number,
  body: unknown,
  fallbackMessage = "Could not load offers."
): string {
  if (isRecord(body) && typeof body.error === "string" && body.error.trim()) {
    return body.error.trim();
  }
  if (status === 400) {
    return "Invalid product link or search query. Enter a product title or supported URL.";
  }
  if (status === 429) {
    return "Too many live lookups right now. Wait a moment and try again, or switch to Demo mode.";
  }
  if (status >= 500) {
    return "Live price service is temporarily unavailable. Try again shortly or switch to Demo mode.";
  }
  return fallbackMessage;
}

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export type LookupFetchOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number; aborted?: boolean };

export async function fetchProductLookup(
  params: string,
  signal?: AbortSignal
): Promise<LookupFetchOutcome<ProductResult>> {
  if (!hasValidProductLookupQuery(params)) {
    return {
      ok: false,
      error: "Enter a product name or paste a supported product URL.",
      status: 400,
    };
  }

  let response: Response;
  try {
    response = await fetch("/api/product?" + params, { signal });
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { ok: false, error: "", aborted: true };
    }
    return {
      ok: false,
      error:
        "Network error while contacting live search. Check your connection and try again, or switch to Demo mode.",
    };
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: formatApiErrorMessage(response.status, body),
    };
  }

  if (!isValidProductResult(body)) {
    return {
      ok: false,
      status: response.status,
      error:
        "Received an unexpected response from the live price service. Please try again.",
    };
  }

  return { ok: true, data: body };
}

export async function fetchVariantLookup(
  query: string,
  signal?: AbortSignal
): Promise<LookupFetchOutcome<VariantLookupResult>> {
  let response: Response;
  try {
    response = await fetch("/api/product/variant?" + query, { signal });
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { ok: false, error: "", aborted: true };
    }
    return {
      ok: false,
      error:
        "Network error while loading that variant. Check your connection and try again.",
    };
  }

  const body = await readJsonSafe(response);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: formatApiErrorMessage(
        response.status,
        body,
        "Could not load that variant."
      ),
    };
  }

  if (!isValidVariantResult(body)) {
    return {
      ok: false,
      status: response.status,
      error: "Received an unexpected variant response. Please try again.",
    };
  }

  return { ok: true, data: body };
}
