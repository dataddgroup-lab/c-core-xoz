import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface LoadingStateProps {
  /** Number of skeleton rows to render */
  rows?: number;
  /** Visual variant */
  variant?: "rows" | "cards" | "table";
  className?: string;
  "data-ocid"?: string;
}

/** Fixed-length skeleton slot descriptors — index is stable by design */
const SKELETON_SLOTS = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
] as const;
const TABLE_COLS: { key: string; flex: number }[] = [
  { key: "name", flex: 2 },
  { key: "date", flex: 1.5 },
  { key: "status", flex: 1 },
  { key: "amount", flex: 1 },
  { key: "action", flex: 0.8 },
];

/**
 * LoadingState — skeleton placeholder for async data loads.
 *
 * Show after 300ms to avoid flashing on fast connections.
 * Always matches the approximate shape of the real content.
 */
export function LoadingState({
  rows = 4,
  variant = "rows",
  className,
  "data-ocid": ocid,
}: LoadingStateProps) {
  const slots = SKELETON_SLOTS.slice(0, Math.min(rows, SKELETON_SLOTS.length));

  return (
    <div
      className={cn("w-full", className)}
      aria-busy="true"
      aria-label="Loading…"
      data-ocid={ocid ?? "loading-state"}
    >
      {variant === "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
          {slots.map((slot) => (
            <div
              key={`card-${slot}`}
              className="rounded-xl border border-border bg-card p-4 space-y-3"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="h-2.5 w-full" />
              <Skeleton className="h-2.5 w-2/3" />
              <div className="flex justify-between pt-1">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-6 w-16" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === "table" && (
        <div className="space-y-0">
          {/* Header row */}
          <div className="flex gap-4 px-4 py-2.5 border-b border-border bg-muted/30">
            {TABLE_COLS.map((col) => (
              <Skeleton
                key={`th-${col.key}`}
                className="h-3"
                style={{ flex: col.flex }}
              />
            ))}
          </div>
          {/* Data rows */}
          {slots.map((slot) => (
            <div
              key={`row-${slot}`}
              className="flex gap-4 px-4 py-3.5 border-b border-border/60"
            >
              {TABLE_COLS.map((col) => (
                <Skeleton
                  key={`td-${slot}-${col.key}`}
                  className="h-3.5"
                  style={{ flex: col.flex }}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {variant === "rows" && (
        <div className="space-y-3 p-4">
          {slots.map((slot) => (
            <div
              key={`row-${slot}`}
              className="flex items-center gap-3 rounded-xl border border-border/50 bg-card p-3.5"
            >
              <Skeleton className="size-9 rounded-lg shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <Skeleton className="h-3.5 w-1/2" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <div className="shrink-0 space-y-1.5 text-right">
                <Skeleton className="h-3 w-16 ml-auto" />
                <Skeleton className="h-5 w-12 rounded-full ml-auto" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default LoadingState;
