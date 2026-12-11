import { Skeleton } from "@/components/ui/misc";

export default function AccountLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-28" />
      <Skeleton className="h-64" />
    </div>
  );
}
