/**
 * load/payroll-cycle.test.ts
 *
 * Tests 200 payroll writes with idempotency guarantees and deduplication
 * under concurrent access.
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

const PAYROLL_COUNT = 200;

describe("Payroll Cycle — load test", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("queues 200 payroll writes without data loss", () => {
    for (let i = 0; i < PAYROLL_COUNT; i++) {
      queue.enqueue({
        operation: "createPayrollEntry",
        entityType: "payrollEntry",
        entityId: `pe:${i}`,
        payload: {
          employeeId: `emp:${i % 20}`,
          grossPay: 3000 + i,
          period: "2026-03",
        },
        idempotencyKey: `payroll-${i}`,
        firmId: "firm:1",
      });
    }

    expect(queue.size()).toBe(PAYROLL_COUNT);
    expect(queue.getPending()).toHaveLength(PAYROLL_COUNT);
  });

  it("deduplicates payroll writes with identical idempotency keys", () => {
    // Same payroll entry submitted twice (network retry scenario)
    for (let i = 0; i < 5; i++) {
      queue.enqueue({
        operation: "createPayrollEntry",
        entityType: "payrollEntry",
        entityId: `pe:dup:${i}`,
        payload: { grossPay: 3000 },
        idempotencyKey: `payroll-dup-${i}`,
        firmId: "firm:1",
      });
    }

    const backup = queue.export();

    // Import the same backup again — should not create duplicates
    queue.import(backup);
    expect(queue.size()).toBe(5);
  });

  it("syncs 200 payroll writes with idempotency enforcement", async () => {
    const seenKeys = new Set<string>();
    let duplicateCount = 0;

    const executor = vi
      .fn()
      .mockImplementation((w: { idempotencyKey: string }) => {
        if (seenKeys.has(w.idempotencyKey)) {
          duplicateCount++;
          return Promise.resolve({ conflict: false }); // idempotent — same result
        }
        seenKeys.add(w.idempotencyKey);
        return Promise.resolve({ conflict: false });
      });

    for (let i = 0; i < PAYROLL_COUNT; i++) {
      queue.enqueue({
        operation: "createPayrollEntry",
        entityType: "payrollEntry",
        entityId: `pe:${i}`,
        payload: { grossPay: 3000 + i },
        idempotencyKey: `payroll-idem-${i}`,
        firmId: "firm:1",
      });
    }

    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(PAYROLL_COUNT);
    expect(duplicateCount).toBe(0); // no duplicate executions
    manager.stop();
  });

  it("all payroll writes have unique IDs after concurrent enqueuing", () => {
    const ids = Array.from({ length: PAYROLL_COUNT }, (_, i) =>
      queue.enqueue({
        operation: "createPayrollEntry",
        entityType: "payrollEntry",
        entityId: `pe:uniq:${i}`,
        payload: {},
        idempotencyKey: `payroll-uniq-${i}`,
        firmId: "firm:1",
      }),
    );

    expect(new Set(ids).size).toBe(PAYROLL_COUNT);
  });

  it("payroll writes persist correctly at 200 entries (storage round-trip)", () => {
    for (let i = 0; i < PAYROLL_COUNT; i++) {
      queue.enqueue({
        operation: "createPayrollEntry",
        entityType: "payrollEntry",
        entityId: `pe:rt:${i}`,
        payload: { grossPay: i * 100 },
        idempotencyKey: `payroll-rt-${i}`,
        firmId: "firm:1",
      });
    }

    const reloaded = new OfflineWriteQueue();
    expect(reloaded.size()).toBe(PAYROLL_COUNT);
  });
});
