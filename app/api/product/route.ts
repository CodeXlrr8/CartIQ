import { z } from "zod";
import { diagnostic } from "@/lib/providers/diagnostics";
import { lookup } from "@/lib/providers/lookup";
import { RateLimited } from "@/lib/providers/rateLimit";
import { LookupError } from "@/lib/urlParse";

export const runtime = "nodejs";
const input = z.object({
  url:z.string().trim().max(2048).optional(),
  q:z.string().trim().min(2).max(200).optional(),
  featured:z.literal("1").optional(),
  mode:z.enum(["live","demo"]).optional(),
}).strict().refine(p=>Number(p.url!==undefined)+Number(p.q!==undefined)===1, "Supply exactly one URL or search title.");


export async function GET(request:Request) {
  try {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some(k=>params.getAll(k).length>1)) throw new LookupError("Duplicate search parameters.");
    const parsed = input.safeParse(Object.fromEntries(params));
    if (!parsed.success) throw new LookupError("Supply one supported URL or a search title (2–200 characters), and mode live or demo.");
    const {url,q,mode} = parsed.data;
    if (parsed.data.featured && !q) throw new LookupError("Select a featured product.");
    const result=await lookup({url,q,mode},{featured:!!parsed.data.featured,headers:request.headers});
    return Response.json(result,{headers:{"Cache-Control":"private, no-store"}});
  } catch (e) {
    const timeout = e instanceof Error && ["TimeoutError","AbortError"].includes(e.name);
    const status = e instanceof LookupError ? e.status : timeout ? 504 : 502;
    const error = e instanceof LookupError ? e.message : timeout ? "The lookup timed out. Try again or search by title." : "Could not complete the product lookup.";
    if (status>=500 || (status===429 && !(e instanceof RateLimited))) {
      const stage=e instanceof LookupError && e.status===503 ? "cache" : "provider";
      console.error("CartIQ live lookup",diagnostic(stage,e));
    }
    const headers=new Headers({"Cache-Control":"no-store"});
    if (e instanceof RateLimited) {
      headers.set("Retry-After",String(Math.max(1,Math.ceil((e.retryAt-Date.now())/1000))));
      return Response.json({error,retryAt:new Date(e.retryAt).toISOString()},{status,headers});
    }
    return Response.json({error},{status,headers});
  }
}
