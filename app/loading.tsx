import { Skeleton } from "@/components/ui/Skeleton";

/** Route-level loading: mirrors the dashboard's heading → KPI → panel layout. */
export default function Loading() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Loading page</span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({length:4}, (_,i) => <div key={i} className="space-y-4 rounded-2xl border border-cq-border bg-cq-surface p-4 sm:p-6">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-3/4" />
        </div>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
