/**
 * backup-restore/pitr-restore.test.ts
 *
 * Tests point-in-time restore: verifies that writes with timestamps in a
 * given range are returned and can be replayed in order.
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

describe("PITR (Point-in-Time Restore)", () => {
  let queue: OfflineWriteQueue;

  const T0 = 1_000_000;
  const T1 = 1_001_000;
  const T2 = 1_002_000;
  const T3 = 1_003_000;

  const fixedWrites = [
    {
      id: "w1",
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:1",
      payload: {},
      timestamp: T0,
      retryCount: 0,
      status: "pending" as const,
      idempotencyKey: "k1",
      firmId: "firm:1",
    },
    {
      id: "w2",
      operation: "createExpense",
      entityType: "expense",
      entityId: "exp:1",
      payload: {},
      timestamp: T1,
      retryCount: 0,
      status: "pending" as const,
      idempotencyKey: "k2",
      firmId: "firm:1",
    },
    {
      id: "w3",
      operation: "createProject",
      entityType: "project",
      entityId: "proj:1",
      payload: {},
      timestamp: T2,
      retryCount: 0,
      status: "pending" as const,
      idempotencyKey: "k3",
      firmId: "firm:1",
    },
    {
      id: "w4",
      operation: "submitInvoice",
      entityType: "invoice",
      entityId: "inv:1",
      payload: {},
      timestamp: T3,
      retryCount: 0,
      status: "pending" as const,
      idempotencyKey: "k4",
      firmId: "firm:1",
    },
  ];

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
    queue.import(JSON.stringify(fixedWrites));
  });

  it("returns writes within a specific time range", () => {
    const inRange = queue.getInRange(T1, T2);
    expect(inRange).toHaveLength(2);
    const ids = inRange.map((w) => w.id);
    expect(ids).toContain("w2");
    expect(ids).toContain("w3");
  });

  it("excludes writes outside the time range", () => {
    const inRange = queue.getInRange(T1, T2);
    const ids = inRange.map((w) => w.id);
    expect(ids).not.toContain("w1"); // before T1
    expect(ids).not.toContain("w4"); // after T2
  });

  it("returns empty array when no writes fall in range", () => {
    const inRange = queue.getInRange(T3 + 1, T3 + 1000);
    expect(inRange).toHaveLength(0);
  });

  it("writes in range can be replayed in timestamp order", async () => {
    const replayOrder: string[] = [];
    const executor = vi.fn().mockImplementation((w: { entityId: string }) => {
      replayOrder.push(w.entityId);
      return Promise.resolve({ conflict: false });
    });

    // Import only the time-ranged writes into a fresh queue for replay
    const rangeWrites = queue.getInRange(T0, T2);
    const replayQueue = new OfflineWriteQueue();
    replayQueue.import(JSON.stringify(rangeWrites));

    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    await manager.syncNow();

    expect(replayOrder).toEqual(["te:1", "exp:1", "proj:1"]);
    manager.stop();
  });

  it("full range [T0, T3] returns all 4 writes", () => {
    const all = queue.getInRange(T0, T3);
    expect(all).toHaveLength(4);
  });
});
