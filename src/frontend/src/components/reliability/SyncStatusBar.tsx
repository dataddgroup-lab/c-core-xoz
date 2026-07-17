import { cn } from "@/lib/utils";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

interface SyncStatusBarProps {
  status: "idle" | "syncing" | "error" | "success";
  pendingCount: number;
  syncedCount: number;
}

/**
 * SyncStatusBar — a slim fixed bar at the bottom of the viewport showing
 * the current sync state. Auto-hides when idle.
 */
export default function SyncStatusBar({
  status,
  pendingCount,
  syncedCount,
}: SyncStatusBarProps) {
  const [visible, setVisible] = useState(false);
  const [progressWidth, setProgressWidth] = useState(0);

  useEffect(() => {
    if (status === "idle") {
      setVisible(false);
      setProgressWidth(0);
      return;
    }

    setVisible(true);

    if (status === "syncing") {
      // Animate progress bar while syncing
      setProgressWidth(0);
      const id = setTimeout(() => setProgressWidth(70), 100);
      return () => clearTimeout(id);
    }

    if (status === "success") {
      setProgressWidth(100);
      // Auto-hide after 3 s
      const id = setTimeout(() => setVisible(false), 3000);
      return () => clearTimeout(id);
    }

    if (status === "error") {
      setProgressWidth(0);
    }
  }, [status]);

  const total = pendingCount + syncedCount;
  const label =
    status === "syncing"
      ? `Syncing ${pendingCount > 0 ? pendingCount : ""} change${pendingCount !== 1 ? "s" : ""}…`
      : status === "success"
        ? "All changes saved"
        : "Sync failed — will retry";

  return (
    <div
      data-ocid="sync-status-bar"
      aria-label={label}
      className={cn(
        "fixed bottom-0 left-0 right-0 z-[45]",
        "transition-transform duration-300 ease-out",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      {/* Progress track */}
      {status === "syncing" && (
        <div className="h-0.5 bg-border w-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-1000 ease-out"
            style={{ width: `${progressWidth}%` }}
          />
        </div>
      )}

      {/* Status strip */}
      <div
        className={cn(
          "flex items-center justify-between px-4 py-1.5 text-xs font-medium",
          status === "syncing" && "bg-card border-t text-muted-foreground",
          status === "success" &&
            "bg-green-500/10 border-t border-green-500/30 text-green-700 dark:text-green-400",
          status === "error" &&
            "bg-destructive/10 border-t border-destructive/30 text-destructive",
        )}
      >
        <div className="flex items-center gap-2">
          {status === "syncing" && (
            <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
          )}
          {status === "success" && (
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          )}
          {status === "error" && (
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          )}
          <span>{label}</span>
        </div>

        {total > 0 && status === "syncing" && (
          <span className="tabular-nums">
            {syncedCount}/{total}
          </span>
        )}
      </div>
    </div>
  );
}
