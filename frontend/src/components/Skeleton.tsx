export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-surface-container-high ${className}`}
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="bg-surface-container border border-outline-variant rounded-lg p-5 space-y-3">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-9 w-20" />
      <Skeleton className="h-3.5 w-36" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-surface-container border border-outline-variant rounded-lg p-4 space-y-3">
      <Skeleton className="h-5 w-48" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, idx) => (
          <Skeleton key={idx} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}
