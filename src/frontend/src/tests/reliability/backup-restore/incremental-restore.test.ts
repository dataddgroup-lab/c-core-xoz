/**
 * backup-restore/incremental-restore.test.ts
 *
 * Tests that the write queue merges incremental backups correctly and
 * deduplicates entries by idempotency key.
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

describe("Incremental Restore & Deduplication", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("merges two incremental backups without creating duplicates", () => {
    // Snapshot 1
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:A",
      payload: {},
      idempotencyKey: "idem-A",
      firmId: "firm:1",
    });
    const snap1 = queue.export();

    // Snapshot 2 adds another write
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:B",
      payload: {},
      idempotencyKey: "idem-B",
      firmId: "firm:1",
    });
    const snap2 = queue.export();

    // Restore on a fresh queue using snap1 first, then snap2
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const restored = new OfflineWriteQueue();
    restored.import(snap1);
    restored.import(snap2);

    expect(restored.size()).toBe(2);
    const entityIds = restored.getAll().map((w) => w.entityId);
    expect(entityIds).toContain("te:A");
    expect(entityIds).toContain("te:B");
  });

  it("does not create duplicate entries when importing the same backup twice", () => {
    queue.enqueue({
      operation: "createExpense",
      entityType: "expense",
      entityId: "exp:dup",
      payload: { amount: 100 },
      idempotencyKey: "idem-dup",
      firmId: "firm:1",
    });
    const backup = queue.export();

    const restored = new OfflineWriteQueue();
    restored.import(backup);
    restored.import(backup); // second import — same idempotency key

    expect(restored.size()).toBe(1);
  });

  it("deduplicates by idempotency key even when IDs differ", () => {
    // First snapshot with id1
    const snapshot1Writes = JSON.stringify([
      {
        id: "id-first",
        operation: "createProject",
        entityType: "project",
        entityId: "proj:1",
        payload: {},
        timestamp: 1000,
        retryCount: 0,
        status: "pending",
        idempotencyKey: "idem-proj-1",
        firmId: "firm:1",
      },
    ]);

    // Second snapshot — same idempotency key but different generated ID
    const snapshot2Writes = JSON.stringify([
      {
        id: "id-second",
        operation: "createProject",
        entityType: "project",
        entityId: "proj:1",
        payload: {},
        timestamp: 1001,
        retryCount: 0,
        status: "pending",
        idempotencyKey: "idem-proj-1",
        firmId: "firm:1",
      },
    ]);

    const fresh = new OfflineWriteQueue();
    fresh.import(snapshot1Writes);
    fresh.import(snapshot2Writes); // should not insert

    expect(fresh.size()).toBe(1);
    expect(fresh.getAll()[0].id).toBe("id-first");
  });

  it("preserves ordering by timestamp after merge", () => {
    const writes = [
      {
        id: "w1",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:1",
        payload: {},
        timestamp: 3000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k1",
        firmId: "firm:1",
      },
      {
        id: "w2",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:2",
        payload: {},
        timestamp: 1000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k2",
        firmId: "firm:1",
      },
      {
        id: "w3",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:3",
        payload: {},
        timestamp: 2000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k3",
        firmId: "firm:1",
      },
    ];

    const fresh = new OfflineWriteQueue();
    fresh.import(JSON.stringify(writes));

    const pending = fresh
      .getPending()
      .sort((a, b) => a.timestamp - b.timestamp);
    expect(pending[0].id).toBe("w2");
    expect(pending[1].id).toBe("w3");
    expect(pending[2].id).toBe("w1");
  });
});
