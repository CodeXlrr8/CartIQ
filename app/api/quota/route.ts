import { searchLimit } from "@/lib/providers/cache";
import { usageTracker } from "@/lib/providers/persistence";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };

/** Remaining live budget for the sidebar footer. Never exposes the provider key. */
export async function GET() {
  if (!process.env.SERPAPI_KEY?.trim()) return Response.json({ configured: false }, { headers });
  try {
    const usage = await usageTracker().usage();
    return Response.json({ configured: true, ...usage, remaining: Math.max(0, usage.limit - usage.used) }, { headers });
  } catch {
    const limit = searchLimit();
    return Response.json({ configured: true, month: new Date().toISOString().slice(0, 7), used: 0, limit, remaining: limit }, { headers });
  }
}
