/**
 * chaos/db-node-failure.test.ts
 *
 * Verifies that writes are queued when the backend returns network errors,
 * that the queue persists across simulated page reloads, and that sync
 * resumes correctly after the backend recovers.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import { SyncManager } from "@/reliability/SyncManager";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ── localStorage mock ────────────────────────────────────────────────────────
const mockStorage: Record<string, string> = {};
const localStorageMock = {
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
};
Object.defineProperty(globalThis, "localStorage", {
  value: localStorageMock,
  writable: true,
});

// ── navigator.onLine mock ───────────────────────────────────────────────────
Object.defineProperty(globalThis, "navigator", {
  value: { onLine: true },
  writable: true,
});

describe("DB Node Failure — chaos tests", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    localStorageMock.clear();
    queue = new OfflineWriteQueue();
  });

  it("queues writes when backend returns a network error", async () => {
    const failingExecutor = vi
      .fn()
      .mockRejectedValue(new Error("Failed to fetch"));
    const manager = new SyncManager();

    // Enqueue a time entry write
    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:123",
      payload: { hours: 8, projectId: "proj:1" },
      idempotencyKey: "idem-001",
      firmId: "firm:1",
    });

    manager.start({ executeWrite: failingExecutor, intervalMs: 99999 });
    await manager.syncNow();

    // Write should still be in the queue, marked failed
    const all = queue.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(id);
    expect(all[0].status).toBe("failed");
    manager.stop();
  });

  it("queue persists across simulated page reload", () => {
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:456",
      payload: { hours: 4 },
      idempotencyKey: "idem-002",
      firmId: "firm:1",
    });

    // Simulate page reload by creating a fresh queue instance
    const reloadedQueue = new OfflineWriteQueue();
    expect(reloadedQueue.size()).toBe(1);
    expect(reloadedQueue.getPending()[0].entityId).toBe("te:456");
  });

  it("sync resumes after backend recovery", async () => {
    let callCount = 0;
    const recoveringExecutor = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount < 3) return Promise.reject(new Error("Failed to fetch"));
      return Promise.resolve({ conflict: false });
    });

    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:789",
      payload: { hours: 2 },
      idempotencyKey: "idem-003",
      firmId: "firm:1",
    });

    const manager = new SyncManager();
    manager.start({ executeWrite: recoveringExecutor, intervalMs: 99999 });

    // First two syncs fail, third succeeds
    await manager.syncNow();
    // Re-enqueue after failed attempt (simulate app re-marking pending)
    queue.markRetrying(id);
    await manager.syncNow();
    queue.markRetrying(id);
    const result = await manager.syncNow();

    expect(result.synced).toBe(1);
    expect(queue.getAll().find((w) => w.id === id)?.status).toBe("synced");
    manager.stop();
  });

  it("increments retry count on each failed attempt", async () => {
    const failingExecutor = vi
      .fn()
      .mockRejectedValue(new Error("Failed to fetch"));
    const manager = new SyncManager();

    const id = queue.enqueue({
      operation: "updateProject",
      entityType: "project",
      entityId: "proj:99",
      payload: { name: "Retried Project" },
      idempotencyKey: "idem-004",
      firmId: "firm:1",
    });

    manager.start({ executeWrite: failingExecutor, intervalMs: 99999 });
    await manager.syncNow();

    const entry = queue.getAll().find((w) => w.id === id);
    expect(entry?.retryCount).toBeGreaterThan(0);
    manager.stop();
  });
});
