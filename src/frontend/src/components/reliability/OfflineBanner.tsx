import { cn } from "@/lib/utils";
import { AlertCircle, RefreshCw, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
}

/**
 * OfflineBanner — sticky top banner shown when the app is offline or
 * has unsynced local writes. Slides down on mount with a CSS transition.
 */
export default function OfflineBanner({
  isOnline,
  pendingCount,
  isSyncing,
}: OfflineBannerProps) {
  const [visible, setVisible] = useState(false);
  const showBanner = !isOnline || pendingCount > 0;

  useEffect(() => {
    if (showBanner) {
      // Small delay so the transition plays on mount
      const id = setTimeout(() => setVisible(true), 30);
      return () => clearTimeout(id);
    }
    setVisible(false);
  }, [showBanner]);

  if (!showBanner) return null;

  return (
    <section
      aria-label="Connectivity status"
      data-ocid="offline-banner"
      className={cn(
        "sticky top-0 z-50 w-full",
        "transition-all duration-300 ease-out",
        visible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-3 px-4 py-2.5",
          "border-b text-sm font-medium",
          !isOnline
            ? "bg-destructive/10 border-destructive/30 text-destructive"
            : "bg-yellow-500/10 border-yellow-500/30 text-yellow-700 dark:text-yellow-400",
        )}
      >
        {/* Left: icon + message */}
        <div className="flex items-center gap-2 min-w-0">
          {!isOnline ? (
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {!isOnline
              ? "You're offline. Changes will be saved locally and synced when you reconnect."
              : "You have unsynced changes."}
          </span>
        </div>

        {/* Right: pending count + sync indicator */}
        <div className="flex items-center gap-3 shrink-0">
          {pendingCount > 0 && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-semibold",
                !isOnline
                  ? "bg-destructive/20 text-destructive"
                  : "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400",
              )}
            >
              {pendingCount} pending
            </span>
          )}

          {isSyncing && (
            <span className="flex items-center gap-1 text-xs">
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              Syncing…
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
