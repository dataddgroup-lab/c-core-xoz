/**
 * offline/offline-expense-entry.test.ts
 *
 * Tests expense entries written offline: persistence across session,
 * and sync with server on reconnection.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import type { QueuedWrite } from "@/reliability/OfflineWriteQueue";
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

const SAMPLE_EXPENSES = [
  {
    amount: 125.5,
    category: "travel",
    vendor: "United Airlines",
    date: "2026-03-01",
    projectId: "proj:1",
    billable: true,
    receiptUrl: null,
  },
  {
    amount: 85.0,
    category: "meals",
    vendor: "Restaurant A",
    date: "2026-03-02",
    projectId: "proj:2",
    billable: false,
    receiptUrl: null,
  },
  {
    amount: 299.99,
    category: "supplies",
    vendor: "Office Max",
    date: "2026-03-03",
    projectId: "proj:1",
    billable: true,
    receiptUrl: null,
  },
];

describe("Offline Expense Entry", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("expense entries are queued while offline", () => {
    for (const [i, exp] of SAMPLE_EXPENSES.entries()) {
      queue.enqueue({
        operation: "createExpense",
        entityType: "expense",
        entityId: `exp:offline:${i}`,
        payload: exp,
        idempotencyKey: `offline-exp-${i}`,
        firmId: "firm:1",
      });
    }

    expect(queue.getPending()).toHaveLength(3);
  });

  it("expense entry amounts are preserved across session reload", () => {
    const id = queue.enqueue({
      operation: "createExpense",
      entityType: "expense",
      entityId: "exp:amount-check",
      payload: { amount: 1234.56, category: "travel" },
      idempotencyKey: "offline-exp-amount",
      firmId: "firm:1",
    });

    const reloaded = new OfflineWriteQueue();
    const entry = reloaded.getAll().find((w: QueuedWrite) => w.id === id);
    const payload = entry?.payload as { amount: number };
    expect(payload?.amount).toBe(1234.56);
  });

  it("multiple expense entries survive session reload intact", () => {
    for (const [i, exp] of SAMPLE_EXPENSES.entries()) {
      queue.enqueue({
        operation: "createExpense",
        entityType: "expense",
        entityId: `exp:session:${i}`,
        payload: exp,
        idempotencyKey: `offline-exp-session-${i}`,
        firmId: "firm:1",
      });
    }

    const reloaded = new OfflineWriteQueue();
    expect(reloaded.size()).toBe(3);

    const payloads = reloaded
      .getAll()
      .map((w) => (w.payload as { amount: number }).amount);
    expect(payloads).toContain(125.5);
    expect(payloads).toContain(85.0);
    expect(payloads).toContain(299.99);
  });

  it("expense entries sync to server on reconnection", async () => {
    for (const [i, exp] of SAMPLE_EXPENSES.entries()) {
      queue.enqueue({
        operation: "createExpense",
        entityType: "expense",
        entityId: `exp:reconnect:${i}`,
        payload: exp,
        idempotencyKey: `offline-exp-reconnect-${i}`,
        firmId: "firm:1",
      });
    }

    Object.defineProperty(globalThis.navigator, "onLine", {
      value: true,
      writable: true,
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(3);
    expect(result.failed).toBe(0);
    manager.stop();
  });

  it("failed expense sync is retried on next sync cycle", async () => {
    const id = queue.enqueue({
      operation: "createExpense",
      entityType: "expense",
      entityId: "exp:retry",
      payload: { amount: 500, category: "equipment" },
      idempotencyKey: "offline-exp-retry",
      firmId: "firm:1",
    });

    let attempt = 0;
    const recoveringExecutor = vi.fn().mockImplementation(() => {
      attempt++;
      if (attempt === 1) return Promise.reject(new Error("Failed to fetch"));
      return Promise.resolve({ conflict: false });
    });

    const manager = new SyncManager();
    manager.start({ executeWrite: recoveringExecutor, intervalMs: 99999 });

    // First sync fails
    await manager.syncNow();
    expect(queue.getAll().find((w) => w.id === id)?.status).toBe("failed");

    // Re-mark as retrying for second attempt
    queue.markRetrying(id);
    const result = await manager.syncNow();
    expect(result.synced).toBe(1);
    manager.stop();
  });
});
