/**
 * offline/sync-on-reconnect.test.ts
 *
 * Tests that SyncManager detects online events, triggers sync, and reports
 * correct results after reconnection.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import { SyncManager } from "@/reliability/SyncManager";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

Object.defineProperty(globalThis, "navigator", {
  value: { onLine: false },
  writable: true,
});

describe("Sync on Reconnect", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("status is offline while navigator.onLine is false", () => {
    const manager = new SyncManager();
    manager.start({ intervalMs: 99999 });
    manager.setOnline(false);
    expect(manager.getStatus()).toBe("offline");
    manager.stop();
  });

  it("setOnline(true) transitions status to idle when no pending writes", () => {
    const manager = new SyncManager();
    manager.start({ intervalMs: 99999 });
    manager.setOnline(false);
    manager.setOnline(true);
    // No pending writes → sync completes immediately → idle
    expect(["idle", "syncing"]).toContain(manager.getStatus());
    manager.stop();
  });

  it("setOnline(true) triggers sync when pending writes exist", async () => {
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:reconnect-1",
      payload: { hours: 4, projectId: "proj:1" },
      idempotencyKey: "reconnect-te-1",
      firmId: "firm:1",
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    manager.setOnline(false);

    Object.defineProperty(globalThis.navigator, "onLine", {
      value: true,
      writable: true,
    });
    manager.setOnline(true);

    // Wait for async sync to complete
    await new Promise((r) => setTimeout(r, 100));

    expect(executor).toHaveBeenCalled();
    manager.stop();
  });

  it("reports correct sync result after reconnection", async () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: `te:rc:${i}`,
      payload: { hours: i + 1 },
      idempotencyKey: `reconnect-rc-${i}`,
      firmId: "firm:1",
    }));

    for (const e of entries) queue.enqueue(e);

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });

    Object.defineProperty(globalThis.navigator, "onLine", {
      value: true,
      writable: true,
    });
    manager.setOnline(true);

    await new Promise((r) => setTimeout(r, 150));
    const result = manager.getLastSyncResult();

    expect(result).not.toBeNull();
    expect(result?.synced).toBe(10);
    expect(result?.failed).toBe(0);
    manager.stop();
  });

  it("stop() prevents further syncs after being called", async () => {
    queue.enqueue({
      operation: "createExpense",
      entityType: "expense",
      entityId: "exp:after-stop",
      payload: { amount: 100 },
      idempotencyKey: "stop-test",
      firmId: "firm:1",
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 50 });
    manager.stop();

    await new Promise((r) => setTimeout(r, 200));
    // Interval should not have fired because stop() was called immediately
    expect(executor).not.toHaveBeenCalled();
  });

  it("getLastSyncResult() returns null before first sync", () => {
    const manager = new SyncManager();
    manager.start({ intervalMs: 99999 });
    expect(manager.getLastSyncResult()).toBeNull();
    manager.stop();
  });

  it("onSyncComplete callback is fired with correct result", async () => {
    queue.enqueue({
      operation: "createProject",
      entityType: "project",
      entityId: "proj:cb",
      payload: { name: "Callback Test" },
      idempotencyKey: "callback-test",
      firmId: "firm:1",
    });

    const onComplete = vi.fn();
    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({
      executeWrite: executor,
      onSyncComplete: onComplete,
      intervalMs: 99999,
    });

    await manager.syncNow();
    expect(onComplete).toHaveBeenCalledOnce();
    const [result] = onComplete.mock.calls[0] as [{ synced: number }];
    expect(result.synced).toBe(1);
    manager.stop();
  });
});
