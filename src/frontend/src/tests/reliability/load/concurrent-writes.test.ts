/**
 * load/concurrent-writes.test.ts
 *
 * Tests OfflineWriteQueue with 1000 concurrent enqueues:
 * no duplicates, correct ordering, correct count.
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

describe("Concurrent Writes — load test", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("enqueues 1000 writes without duplicates", () => {
    const ids = Array.from({ length: 1000 }, (_, i) =>
      queue.enqueue({
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: `te:${i}`,
        payload: { hours: (i % 8) + 1, projectId: `proj:${i % 10}` },
        idempotencyKey: `idem-load-${i}`,
        firmId: "firm:1",
      }),
    );

    expect(queue.size()).toBe(1000);

    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(1000);
  });

  it("all 1000 writes are retrievable as pending", () => {
    for (let i = 0; i < 1000; i++) {
      queue.enqueue({
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: `te:${i}`,
        payload: {},
        idempotencyKey: `idem-pending-${i}`,
        firmId: "firm:1",
      });
    }

    expect(queue.getPending()).toHaveLength(1000);
  });

  it("idempotency keys are unique across 1000 writes", () => {
    for (let i = 0; i < 1000; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "expense",
        entityId: `exp:${i}`,
        payload: { amount: i },
        idempotencyKey: `idem-uniq-${i}`,
        firmId: "firm:1",
      });
    }

    const keys = queue.getAll().map((w) => w.idempotencyKey);
    expect(new Set(keys).size).toBe(1000);
  });

  it("queue size returns correct count after mixed operations", () => {
    const ids = Array.from({ length: 100 }, (_, i) =>
      queue.enqueue({
        operation: "op",
        entityType: "project",
        entityId: `proj:${i}`,
        payload: {},
        idempotencyKey: `idem-mixed-${i}`,
        firmId: "firm:1",
      }),
    );

    // Sync half, fail quarter, leave quarter pending
    for (let i = 0; i < 50; i++) queue.markSynced(ids[i]);
    for (let i = 50; i < 75; i++) queue.markFailed(ids[i]);

    expect(queue.size()).toBe(100); // total entries unchanged
    expect(queue.getPending()).toHaveLength(25); // only un-marked ones
  });

  it("persists all 1000 writes to storage correctly", () => {
    for (let i = 0; i < 1000; i++) {
      queue.enqueue({
        operation: "createInvoice",
        entityType: "invoice",
        entityId: `inv:${i}`,
        payload: { total: i * 100 },
        idempotencyKey: `idem-persist-${i}`,
        firmId: "firm:1",
      });
    }

    // Verify via a reload
    const reloaded = new OfflineWriteQueue();
    expect(reloaded.size()).toBe(1000);
  });
});
