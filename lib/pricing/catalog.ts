import type { Product, Variant } from "@/lib/types";

export interface CatalogMatchResult {
  matched: boolean;
  product: Product | null;
  variant: Variant | null;
  matchReason: "url" | "id" | "fuzzy" | "none";
  suggestions: Product[];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function pickBestVariant(product: Product, queryLower: string): Variant | null {
  for (const variant of product.variants) {
    const labelTokens = tokenize(variant.label);
    if (labelTokens.some((tok) => tok.length >= 3 && queryLower.includes(tok))) {
      return variant;
    }
    for (const val of Object.values(variant.attrs)) {
      if (val.length >= 3 && queryLower.includes(val.toLowerCase())) {
        return variant;
      }
    }
  }
  return product.variants[0] ?? null;
}

/**
 * Resolves a pasted product URL or search query against the seeded catalog
 * using `urlPatterns`, ASIN/FSN/item ID substrings, and fuzzy title matching.
 */
export function resolveCatalogQuery(
  rawQuery: string,
  products: Product[]
): CatalogMatchResult {
  const query = rawQuery.trim();
  const normalized = query.toLowerCase();

  if (!normalized) {
    return {
      matched: false,
      product: null,
      variant: null,
      matchReason: "none",
      suggestions: products.slice(0, 4),
    };
  }

  // 1. Direct product ID match
  const byId = products.find((p) => p.id.toLowerCase() === normalized);
  if (byId) {
    return {
      matched: true,
      product: byId,
      variant: pickBestVariant(byId, normalized),
      matchReason: "id",
      suggestions: [],
    };
  }

  // 2. URL pattern / ASIN / FSN / Croma item ID substring match
  for (const product of products) {
    for (const pattern of product.urlPatterns) {
      const pLower = pattern.toLowerCase();
      if (normalized.includes(pLower)) {
        return {
          matched: true,
          product,
          variant: pickBestVariant(product, normalized),
          matchReason:
            normalized.includes("http") || normalized.includes(".")
              ? "url"
              : "id",
          suggestions: [],
        };
      }
    }
  }

  // Extract ASIN/ID-like tokens from a URL path and check partial matches
  const looksLikeUrl =
    normalized.startsWith("http://") ||
    normalized.startsWith("https://") ||
    normalized.startsWith("www.") ||
    /\.(in|com)\//.test(normalized);

  if (looksLikeUrl) {
    // Do NOT fuzzy match unknown URLs by generic brand words if an explicit unknown product ID is in the URL;
    // only check if title slug clearly matches a catalog product
    // Compare complete aliases in the path so a different model in the
    // same family (e.g. Galaxy S25) cannot match on brand and family alone.
    const path = normalized.replace(/^(?:https?:\/\/)?[^/]+/, "").split(/[?#]/, 1)[0];
    const words = (value: string) => value.replace(/[^a-z0-9]+/g, " ").trim();
    const slug = " " + words(path) + " ";
    const bestProduct = products.find(product =>
      [product.title, ...product.urlPatterns.filter(alias => alias.includes(" "))]
        .some(alias => slug.includes(" " + words(alias.toLowerCase()) + " "))
    );

    if (bestProduct) {
      return {
        matched: true,
        product: bestProduct,
        variant: pickBestVariant(bestProduct, normalized),
        matchReason: "url",
        suggestions: [],
      };
    }

    return {
      matched: false,
      product: null,
      variant: null,
      matchReason: "none",
      suggestions: products.slice(0, 4),
    };
  }

  // 3. Fuzzy title/brand/category token match for text search
  const queryTokens = tokenize(normalized);
  if (queryTokens.length === 0) {
    return {
      matched: false,
      product: null,
      variant: null,
      matchReason: "none",
      suggestions: products.slice(0, 4),
    };
  }

  let bestFuzzy: Product | null = null;
  let bestScore = 0;

  for (const product of products) {
    const haystack = `${product.brand} ${product.title} ${product.variants
      .map((v) => v.label)
      .join(" ")}`.toLowerCase();

    let score = 0;
    for (const qt of queryTokens) {
      if (haystack.includes(qt)) {
        score += qt.length >= 4 ? 2 : 1;
      }
    }
    if (haystack.includes(normalized)) {
      score += 5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestFuzzy = product;
    }
  }

  if (bestFuzzy && bestScore >= 2) {
    return {
      matched: true,
      product: bestFuzzy,
      variant: pickBestVariant(bestFuzzy, normalized),
      matchReason: "fuzzy",
      suggestions: [],
    };
  }

  return {
    matched: false,
    product: null,
    variant: null,
    matchReason: "none",
    suggestions: products.slice(0, 4),
  };
}
