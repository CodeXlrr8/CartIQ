const DEFAULT_SITE_URL = "http://localhost:3000";

function parseHttpUrl(
  raw: string | undefined,
  options: { forceHttps?: boolean; allowBareHost?: boolean } = {}
): URL | null {
  const trimmed = raw?.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (!options.allowBareHost || candidate.startsWith("//")) {
      return null;
    }
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) {
      return null;
    }
    if (options.forceHttps && parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Resolves metadataBase in priority order:
 * 1. NEXT_PUBLIC_SITE_URL
 * 2. VERCEL_URL (with HTTPS scheme)
 * 3. http://localhost:3000
 */
export function resolveMetadataBase(
  env: Record<string, string | undefined> = process.env
): URL {
  return (
    parseHttpUrl(env.NEXT_PUBLIC_SITE_URL) ??
    parseHttpUrl(env.VERCEL_URL, { forceHttps: true, allowBareHost: true }) ??
    new URL(DEFAULT_SITE_URL)
  );
}
