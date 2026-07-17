/**
 * consistency/event-sourcing-replay.test.ts
 *
 * Tests that SyncManager replays writes in the correct chronological order
 * and that write ordering is preserved under replay.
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
  value: { onLine: true },
  writable: true,
});

describe("Event Sourcing Replay", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("syncs writes in ascending timestamp order", async () => {
    // Insert writes with out-of-order timestamps
    const outOfOrder = [
      {
        id: "e3",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:3",
        payload: { seq: 3 },
        timestamp: 3000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k3",
        firmId: "firm:1",
      },
      {
        id: "e1",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:1",
        payload: { seq: 1 },
        timestamp: 1000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k1",
        firmId: "firm:1",
      },
      {
        id: "e2",
        operation: "op",
        entityType: "timeEntry",
        entityId: "te:2",
        payload: { seq: 2 },
        timestamp: 2000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "k2",
        firmId: "firm:1",
      },
    ];
    queue.import(JSON.stringify(outOfOrder));

    const replayedSeqs: number[] = [];
    const executor = vi.fn().mockImplementation((w: { payload: unknown }) => {
      const p = w.payload as { seq: number };
      replayedSeqs.push(p.seq);
      return Promise.resolve({ conflict: false });
    });

    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    await manager.syncNow();

    expect(replayedSeqs).toEqual([1, 2, 3]);
    manager.stop();
  });

  it("a failed write does not block subsequent writes", async () => {
    queue.import(
      JSON.stringify([
        {
          id: "f1",
          operation: "op",
          entityType: "timeEntry",
          entityId: "te:fail",
          payload: {},
          timestamp: 1000,
          retryCount: 0,
          status: "pending" as const,
          idempotencyKey: "fail-k1",
          firmId: "firm:1",
        },
        {
          id: "s2",
          operation: "op",
          entityType: "timeEntry",
          entityId: "te:succeed",
          payload: {},
          timestamp: 2000,
          retryCount: 0,
          status: "pending" as const,
          idempotencyKey: "succ-k2",
          firmId: "firm:1",
        },
      ]),
    );

    let call = 0;
    const executor = vi.fn().mockImplementation(() => {
      call++;
      if (call === 1) return Promise.reject(new Error("transient"));
      return Promise.resolve({ conflict: false });
    });

    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(1);
    expect(result.failed).toBe(1);
    manager.stop();
  });

  it("replayed writes produce the same sequence on multiple replay runs", async () => {
    const writes = [
      {
        id: "r1",
        operation: "op",
        entityType: "invoice",
        entityId: "inv:1",
        payload: {},
        timestamp: 1000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "rk1",
        firmId: "firm:1",
      },
      {
        id: "r2",
        operation: "op",
        entityType: "invoice",
        entityId: "inv:2",
        payload: {},
        timestamp: 2000,
        retryCount: 0,
        status: "pending" as const,
        idempotencyKey: "rk2",
        firmId: "firm:1",
      },
    ];

    const sequences: string[][] = [];

    for (let run = 0; run < 3; run++) {
      for (const k of Object.keys(mockStorage)) delete mockStorage[k];
      const q = new OfflineWriteQueue();
      q.import(JSON.stringify(writes));

      const order: string[] = [];
      const executor = vi.fn().mockImplementation((w: { entityId: string }) => {
        order.push(w.entityId);
        return Promise.resolve({ conflict: false });
      });

      const manager = new SyncManager();
      manager.start({ executeWrite: executor, intervalMs: 99999 });
      await manager.syncNow();
      sequences.push(order);
      manager.stop();
    }

    expect(sequences[0]).toEqual(sequences[1]);
    expect(sequences[1]).toEqual(sequences[2]);
  });

  it("SyncResult reports correct counts after replay", async () => {
    const writes = Array.from({ length: 5 }, (_, i) => ({
      id: `wr${i}`,
      operation: "op",
      entityType: "timeEntry",
      entityId: `te:${i}`,
      payload: {},
      timestamp: i * 1000,
      retryCount: 0,
      status: "pending" as const,
      idempotencyKey: `kr${i}`,
      firmId: "firm:1",
    }));

    queue.import(JSON.stringify(writes));

    const manager = new SyncManager();
    manager.start({
      executeWrite: () => Promise.resolve({ conflict: false }),
      intervalMs: 99999,
    });
    const result = await manager.syncNow();

    expect(result.synced).toBe(5);
    expect(result.failed).toBe(0);
    expect(result.conflicts).toBe(0);
    manager.stop();
  });
});
