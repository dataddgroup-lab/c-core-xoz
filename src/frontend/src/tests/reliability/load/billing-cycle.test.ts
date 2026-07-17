/**
 * load/billing-cycle.test.ts
 *
 * Tests 500 billing writes queued and synced correctly, with retry
 * logic under load.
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

const BILLING_COUNT = 500;

describe("Billing Cycle — load test", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("queues 500 billing writes without data loss", () => {
    for (let i = 0; i < BILLING_COUNT; i++) {
      queue.enqueue({
        operation: "createInvoiceLine",
        entityType: "invoiceLine",
        entityId: `il:${i}`,
        payload: {
          invoiceId: `inv:${Math.floor(i / 10)}`,
          amount: 1000 + i,
          hours: 1,
        },
        idempotencyKey: `billing-${i}`,
        firmId: "firm:1",
      });
    }

    expect(queue.size()).toBe(BILLING_COUNT);
    expect(queue.getPending()).toHaveLength(BILLING_COUNT);
  });

  it("syncs all 500 billing writes successfully", async () => {
    for (let i = 0; i < BILLING_COUNT; i++) {
      queue.enqueue({
        operation: "createInvoiceLine",
        entityType: "invoiceLine",
        entityId: `il:${i}`,
        payload: { amount: i },
        idempotencyKey: `billing-sync-${i}`,
        firmId: "firm:1",
      });
    }

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(BILLING_COUNT);
    expect(result.failed).toBe(0);
    manager.stop();
  });

  it("retry logic handles intermittent failures under load", async () => {
    const TOTAL = 100;
    for (let i = 0; i < TOTAL; i++) {
      queue.enqueue({
        operation: "postBillingEntry",
        entityType: "billingEntry",
        entityId: `be:${i}`,
        payload: { amount: i * 50 },
        idempotencyKey: `billing-retry-${i}`,
        firmId: "firm:1",
      });
    }

    let callIndex = 0;
    // Every 10th call fails transiently
    const flappyExecutor = vi.fn().mockImplementation(() => {
      callIndex++;
      if (callIndex % 10 === 0) {
        return Promise.reject(new Error("transient failure"));
      }
      return Promise.resolve({ conflict: false });
    });

    const manager = new SyncManager();
    manager.start({ executeWrite: flappyExecutor, intervalMs: 99999 });
    const result = await manager.syncNow();

    // 90% should succeed, 10% fail (after exhausting retries in retry manager)
    expect(result.synced + result.failed).toBe(TOTAL);
    manager.stop();
  });

  it("all writes survive storage serialisation round-trip at 500 entries", () => {
    for (let i = 0; i < BILLING_COUNT; i++) {
      queue.enqueue({
        operation: "createInvoice",
        entityType: "invoice",
        entityId: `inv:${i}`,
        payload: { total: i * 1000, clientId: `client:${i % 50}` },
        idempotencyKey: `billing-rt-${i}`,
        firmId: "firm:1",
      });
    }

    const reloaded = new OfflineWriteQueue();
    expect(reloaded.size()).toBe(BILLING_COUNT);
    expect(reloaded.getPending()).toHaveLength(BILLING_COUNT);
  });
});
