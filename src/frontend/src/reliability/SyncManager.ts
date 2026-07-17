/**
 * SyncManager — orchestrates periodic sync of queued writes when the
 * connection is restored. Listens to navigator.onLine changes.
 */

import { writeQueue } from "./OfflineWriteQueue";
import type { QueuedWrite } from "./OfflineWriteQueue";
import { retryManager } from "./RetryManager";

export type SyncStatus = "idle" | "syncing" | "error" | "offline";

export interface SyncResult {
  synced: number;
  failed: number;
  conflicts: number;
  duration: number;
}

export interface SyncManagerOptions {
  onSyncStart: () => void;
  onSyncComplete: (result: SyncResult) => void;
  onSyncError: (error: unknown) => void;
  onStatusChange: (status: SyncStatus) => void;
  /**
   * Executor called for each pending write. Should call the real backend.
   * Returns true if write succeeded, false if conflict, throws on error.
   */
  executeWrite: (write: QueuedWrite) => Promise<{ conflict: boolean }>;
  intervalMs: number;
}

const DEFAULT_INTERVAL_MS = 15_000;

export class SyncManager {
  private status: SyncStatus = "idle";
  private lastResult: SyncResult | null = null;
  private options: Partial<SyncManagerOptions> = {};
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private isSyncing = false;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", () => this.setOnline(true));
      window.addEventListener("offline", () => this.setOnline(false));
    }
  }

  start(options?: Partial<SyncManagerOptions>): void {
    this.options = { ...this.options, ...options };
    const interval = this.options.intervalMs ?? DEFAULT_INTERVAL_MS;

    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
    }

    this.intervalHandle = setInterval(() => {
      if (navigator.onLine && !this.isSyncing) {
        void this.syncNow();
      }
    }, interval);
  }

  stop(): void {
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  async syncNow(): Promise<SyncResult> {
    if (this.isSyncing) {
      return (
        this.lastResult ?? { synced: 0, failed: 0, conflicts: 0, duration: 0 }
      );
    }

    const startTime = Date.now();
    this.isSyncing = true;
    this.setStatus("syncing");
    this.options.onSyncStart?.();

    const pending = writeQueue.getPending();

    // Sort by timestamp to preserve ordering
    pending.sort((a, b) => a.timestamp - b.timestamp);

    let synced = 0;
    let failed = 0;
    let conflicts = 0;

    for (const write of pending) {
      writeQueue.markRetrying(write.id);
      try {
        const executor = this.options.executeWrite;
        if (!executor) {
          // No executor wired — leave pending
          writeQueue.markFailed(write.id);
          failed++;
          continue;
        }

        const result = await retryManager.retry(() => executor(write), {
          onRetry: (attempt, _err, delayMs) => {
            console.warn(
              `[SyncManager] Retrying write ${write.id} (attempt ${attempt}, delay ${delayMs}ms)`,
            );
          },
        });

        if (result.conflict) {
          conflicts++;
          writeQueue.markFailed(write.id);
        } else {
          synced++;
          writeQueue.markSynced(write.id);
        }
      } catch (err) {
        failed++;
        writeQueue.incrementRetry(write.id);
        writeQueue.markFailed(write.id);
        this.options.onSyncError?.(err);
      }
    }

    const duration = Date.now() - startTime;
    const result: SyncResult = { synced, failed, conflicts, duration };
    this.lastResult = result;
    this.isSyncing = false;

    this.setStatus(failed > 0 ? "error" : "idle");
    this.options.onSyncComplete?.(result);
    return result;
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  getLastSyncResult(): SyncResult | null {
    return this.lastResult;
  }

  setOnline(online: boolean): void {
    const next: SyncStatus = online ? "idle" : "offline";
    if (this.status === "syncing" && online) return; // don't interrupt
    this.setStatus(next);
    if (online && writeQueue.hasPending()) {
      void this.syncNow();
    }
  }

  private setStatus(status: SyncStatus): void {
    if (this.status !== status) {
      this.status = status;
      this.options.onStatusChange?.(status);
    }
  }
}

/** Default singleton instance. */
export const syncManager = new SyncManager();
export default syncManager;
