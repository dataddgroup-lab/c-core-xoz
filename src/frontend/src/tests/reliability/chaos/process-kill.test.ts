/**
 * chaos/process-kill.test.ts
 *
 * Verifies that the OfflineWriteQueue survives a simulated process kill
 * (localStorage cleared and recreated) and that partial sync state is
 * recovered correctly on restart.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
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

describe("Process Kill — chaos tests", () => {
  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
  });

  it("recovers all pending writes after storage is recreated", () => {
    const queue = new OfflineWriteQueue();
    const ids = ["a", "b", "c"].map((suffix) =>
      queue.enqueue({
        operation: "createExpense",
        entityType: "expense",
        entityId: `exp:${suffix}`,
        payload: { amount: 100 },
        idempotencyKey: `idem-pk-${suffix}`,
        firmId: "firm:1",
      }),
    );

    // Simulate process kill + restart by creating a fresh instance
    const restored = new OfflineWriteQueue();
    expect(restored.size()).toBe(3);
    const restoredIds = restored.getPending().map((w) => w.id);
    for (const id of ids) {
      expect(restoredIds).toContain(id);
    }
  });

  it("partial sync state is recovered — synced writes are excluded from pending", () => {
    const queue = new OfflineWriteQueue();
    const id1 = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:1",
      payload: {},
      idempotencyKey: "idem-partial-1",
      firmId: "firm:1",
    });
    const id2 = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:2",
      payload: {},
      idempotencyKey: "idem-partial-2",
      firmId: "firm:1",
    });

    queue.markSynced(id1);

    // Simulate restart
    const restored = new OfflineWriteQueue();
    const pending = restored.getPending();
    expect(pending.map((w) => w.id)).not.toContain(id1);
    expect(pending.map((w) => w.id)).toContain(id2);
  });

  it("failed writes remain in queue across restart", () => {
    const queue = new OfflineWriteQueue();
    const id = queue.enqueue({
      operation: "updateProject",
      entityType: "project",
      entityId: "proj:fail",
      payload: { budget: 50000 },
      idempotencyKey: "idem-fail-restart",
      firmId: "firm:1",
    });
    queue.markFailed(id);

    const restored = new OfflineWriteQueue();
    const all = restored.getAll();
    const entry = all.find((w) => w.id === id);
    expect(entry?.status).toBe("failed");
  });

  it("retryCount survives a restart", () => {
    const queue = new OfflineWriteQueue();
    const id = queue.enqueue({
      operation: "submitInvoice",
      entityType: "invoice",
      entityId: "inv:1",
      payload: {},
      idempotencyKey: "idem-retry-restart",
      firmId: "firm:1",
    });
    queue.incrementRetry(id);
    queue.incrementRetry(id);

    const restored = new OfflineWriteQueue();
    const entry = restored.getAll().find((w) => w.id === id);
    expect(entry?.retryCount).toBe(2);
  });
});
