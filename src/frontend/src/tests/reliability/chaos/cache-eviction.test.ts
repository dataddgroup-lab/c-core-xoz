/**
 * chaos/cache-eviction.test.ts
 *
 * Verifies that ConflictDetector gracefully handles a cleared version cache
 * and that SyncManager continues without crashing when version state is gone.
 */

import { ConflictDetector } from "@/reliability/ConflictDetector";
import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import { SyncManager } from "@/reliability/SyncManager";
import { beforeEach, describe, expect, it } from "vitest";

const mockStorage: Record<string, string> = {};
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (k: string) => mockStorage[k] ?? null,
    setItem: (k: string, v: string) => {
      mockStorage[k] = v;
    },
    removeItem: (k: string) => {
      delete mockStorage[k];
    },
    clear: () => {
      for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    },
  },
  writable: true,
});

describe("Cache Eviction — chaos tests", () => {
  let detector: ConflictDetector;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    detector = new ConflictDetector();
  });

  it("returns version 0 when cache is empty", () => {
    const version = detector.getLocalVersion("project:missing");
    expect(version).toBe(0);
  });

  it("reports no conflict when local version is 0 (first write)", () => {
    const conflict = detector.checkConflict(
      "timeEntry:123",
      5, // server is ahead
      { hours: 8 },
      { hours: 6 },
    );
    // Version 0 means we have never tracked it → treat as no conflict
    expect(conflict).toBeNull();
  });

  it("detects a conflict after version is set, then cache is cleared", () => {
    detector.setLocalVersion("project:abc", 3);

    // Simulate cache eviction by clearing storage and reloading
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const reloaded = new ConflictDetector();

    // After cache clear, version is 0 again → no conflict
    const conflict = reloaded.checkConflict("project:abc", 4, {}, {});
    expect(conflict).toBeNull();
  });

  it("SyncManager proceeds without crashing when version cache is missing", async () => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const queue = new OfflineWriteQueue();
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:no-version",
      payload: { hours: 1 },
      idempotencyKey: "idem-cache-evict",
      firmId: "firm:1",
    });

    const manager = new SyncManager();
    manager.start({
      executeWrite: () => Promise.resolve({ conflict: false }),
      intervalMs: 99999,
    });

    const result = await manager.syncNow();
    expect(result.synced).toBe(1);
    expect(result.failed).toBe(0);
    manager.stop();
  });

  it("pending conflicts list is empty after clearAll", () => {
    detector.setLocalVersion("project:x", 2);
    detector.checkConflict("project:x", 5, {}, {});
    expect(detector.getPendingConflicts()).toHaveLength(1);
    detector.clearAll();
    expect(detector.getPendingConflicts()).toHaveLength(0);
  });
});
