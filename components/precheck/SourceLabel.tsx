import { Badge } from "@/components/ui/Badge";
import { Database, Radio } from "lucide-react";

/**
 * Per-panel data-source tag: "Live" or "Demo" plus when the data was fetched.
 * Every Pre-Check panel carries one so it is always clear what you are reading.
 */
export function SourceLabel({ source, fetchedAt }: { source: "live" | "demo"; fetchedAt: string | number }) {
  const date = new Date(fetchedAt);
  return (
    <div className="flex items-center gap-2 text-xs text-cq-muted">
      <Badge className="shrink-0" icon={source === "live" ? <Radio size={12}/> : <Database size={12}/>} tone={source === "live" ? "green" : "neutral"}>{source === "live" ? "Live" : "Demo"}</Badge>
      <time dateTime={date.toISOString()}>Last updated {date.toLocaleString()}</time>
    </div>
  );
}
