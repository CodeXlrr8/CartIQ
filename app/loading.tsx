import { Skeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <div role="status" className="space-y-5">
    <span className="sr-only">Loading page</span>
    <Skeleton className="h-8 w-48" />
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-28" /><Skeleton className="h-28" />
    </div>
    <Skeleton className="h-64" />
  </div>;
}
