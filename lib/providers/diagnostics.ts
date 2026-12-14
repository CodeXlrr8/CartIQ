import "server-only";

type Stage = "cache" | "usage tracker" | "rate limiter" | "snapshot save" | "snapshot read" | "provider" | "details" | "request";
function safeText(value:string) {
  for (const name of ["SERPAPI_KEY","SUPABASE_SERVICE_KEY","UPSTASH_REDIS_REST_TOKEN","CRON_SECRET"]) {
    const secret=process.env[name]?.trim();
    if (secret) {
      value=value.replaceAll(secret,"[redacted]").replaceAll(encodeURIComponent(secret),"[redacted]");
    }
  }
  return value.replace(/https?:\/\/\S+/gi,"[url]").replace(/Bearer\s+\S+/gi,"Bearer [redacted]")
    .replace(/[\r\n]+/g," ").slice(0,500);
}
export function diagnostic(stage:Stage,error:unknown) {
  const messages:string[]=[];
  let current=error;
  for (let depth=0;current && depth<3;depth++) {
    if (typeof current==="string") {messages.push(safeText(current)); break;}
    if (typeof current!=="object") break;
    const detail=current as {code?:unknown; message?:unknown; cause?:unknown};
    messages.push(safeText([detail.code,detail.message].filter(v=>typeof v==="string").join(" ")));
    current=detail.cause;
  }
  return {stage,cause:messages.filter(Boolean).join(" — ") || "Unspecified error"};
}
export function logFailure(stage:Stage,error:unknown) {
  console.error("CartIQ live lookup",diagnostic(stage,error));
}
