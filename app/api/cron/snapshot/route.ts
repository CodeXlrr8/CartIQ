import { createHash, timingSafeEqual } from "node:crypto";
import { featuredLive } from "@/config/featuredLive";
import { QuotaReached } from "@/lib/providers/cache";
import { lookup } from "@/lib/providers/lookup";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const digest=(value:string)=>createHash("sha256").update(value).digest();
export async function GET(request:Request) {
  const secret=process.env.CRON_SECRET?.trim();
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") || ""),digest("Bearer "+secret)))
    return Response.json({error:"Unauthorized"},{status:401});
  if (!process.env.SERPAPI_KEY?.trim()) return Response.json({refreshed:0,skipped:"Live search is unconfigured"});
  let refreshed=0, failed=0;
  for (const q of featuredLive) {
    try {
      const result=await lookup({q,mode:"live"},{cron:true});
      if (!result.cached) refreshed++;
    } catch (error) {
      if (error instanceof QuotaReached) return Response.json({refreshed,failed,quotaReached:true});
      failed++;
    }
  }
  return Response.json({refreshed,failed},{status:failed ? 502 : 200});
}
