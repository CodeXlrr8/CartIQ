import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { logFailure } from "./diagnostics";
import { database } from "./persistence";
import { LookupError } from "../urlParse";

export class RateLimited extends LookupError {
  constructor(public retryAt:number) {
    super("Hourly live lookup limit reached. Try again at "+new Date(retryAt).toISOString()+".",429);
  }
}
export class MemoryRateLimit {
  private windows = new Map<string,{count:number; end:number}>();
  take(hash:string,now=Date.now(),enforce=true) {
    let window = this.windows.get(hash);
    if (!window || now>=window.end) {
      for (const [key,value] of this.windows) if (value.end<=now) this.windows.delete(key);
      window={count:0,end:now+3600000};
      this.windows.set(hash,window);
    }
    if (enforce && window.count>=5) throw new RateLimited(window.end);
    window.count++;
  }
}
const memory = new MemoryRateLimit();
const localSalt = randomUUID();
let limiter:Ratelimit | undefined;
export async function checkIp(headers:Headers) {
  const ip = (headers.get("x-vercel-forwarded-for") || headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const hash = createHmac("sha256",process.env.SUPABASE_SERVICE_KEY || process.env.SERPAPI_KEY || localSalt).update(ip).digest("hex");
  try {
    if (await remoteLimit(hash)) {
      memory.take(hash,Date.now(),false);
      return;
    }
  } catch (error) {
    if (error instanceof RateLimited) throw error;
    logFailure("rate limiter",error);
  }
  memory.take(hash);
}
async function remoteLimit(hash:string) {
  const url=process.env.UPSTASH_REDIS_REST_URL, token=process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    limiter ??= new Ratelimit({redis:new Redis({url,token}),limiter:Ratelimit.fixedWindow(5,"1 h"),prefix:"cartiq:ip",analytics:false,timeout:2000});
    const result=await limiter.limit(hash);
    if (result.reason==="timeout") throw new Error("Upstash rate limit timed out");
    if (!result.success) throw new RateLimited(result.reset);
    return true;
  }
  const db=database();
  if (!db) return false;
  const {data,error}=await db.rpc("limit_lookup",{p_hash:hash});
  if (error) throw error;
  if (data!==0) throw new RateLimited(Number(data));
  return true;
}
