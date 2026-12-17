"use client";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "h-4 w-full rounded-lg" }: SkeletonProps) {
  return <div aria-hidden="true" className={`sami-skeleton-block ${className}`} />;
}

interface SkeletonCardProps {
  lines?: number;
  hasHeader?: boolean;
  className?: string;
}

export function SkeletonCard({
  lines = 3,
  hasHeader = true,
  className = ""
}: SkeletonCardProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D] ${className}`}
    >
      {hasHeader ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-40 rounded-lg" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      ) : null}
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <Skeleton
            key={idx}
            className={`h-3.5 rounded-md ${
              idx === lines - 1 ? "w-2/3" : "w-full"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

interface SkeletonTableProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function SkeletonTable({
  rows = 5,
  columns = 4,
  className = ""
}: SkeletonTableProps) {
  return (
    <div
      aria-hidden="true"
      className={`overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] ${className}`}
    >
      <div className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 px-4 py-3 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }).map((_, idx) => (
            <Skeleton key={idx} className="h-3.5 w-24 rounded-md" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid items-center gap-3 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, colIdx) => (
              <Skeleton
                key={colIdx}
                className={`h-4 rounded-md ${colIdx === 0 ? "w-4/5" : "w-3/5"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

interface SkeletonCalendarProps {
  className?: string;
}

export function SkeletonCalendar({ className = "" }: SkeletonCalendarProps) {
  return (
    <div
      aria-hidden="true"
      className={`space-y-4 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-7 w-44 rounded-lg" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-xl" />
          <Skeleton className="h-9 w-24 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, idx) => (
          <Skeleton key={`hdr-${idx}`} className="h-4 w-full rounded-md" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, idx) => (
          <Skeleton key={`cell-${idx}`} className="h-20 w-full rounded-xl sm:h-24" />
        ))}
      </div>
    </div>
  );
}
