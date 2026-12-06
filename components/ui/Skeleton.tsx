export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-line/70 motion-reduce:animate-none ${className}`}
    />
  );
}

/** Row-shaped skeleton (thumbnail + lines), matching the list pages. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-3 lg:grid-cols-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex gap-4 rounded-lg border border-line bg-panel p-3 shadow-xs sm:p-4">
          <Skeleton className="h-16 w-16 shrink-0 sm:h-[4.5rem] sm:w-[4.5rem]" />
          <div className="flex-1 space-y-2.5 py-1">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Same grid as the tool catalogue (2 / 3 / 4 columns). */
export const TOOL_GRID_CLASS = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";

export function ToolCardSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-lg border border-line bg-panel shadow-xs">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-2 p-3 sm:p-4">
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="mt-3 h-6 w-24 rounded-full" />
      </div>
    </div>
  );
}

export function ToolGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading tools" className={TOOL_GRID_CLASS}>
      {Array.from({ length: count }, (_, i) => (
        <ToolCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Browse-shaped page skeleton (title row, search, chips, card grid). The app shell stays mounted around it. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <div className="space-y-2">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-11 w-full" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full lg:h-9" />
        ))}
      </div>
      <ToolGridSkeleton />
    </div>
  );
}
