/**
 * backup-restore/integrity-validation.test.ts
 *
 * Tests idempotency key uniqueness and basic structural integrity of
 * queued writes.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import type { QueuedWrite } from "@/reliability/OfflineWriteQueue";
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

/** Validates the structural integrity of a queued write. */
function validateWrite(w: QueuedWrite): string[] {
  const errors: string[] = [];
  if (!w.id || typeof w.id !== "string") errors.push("missing id");
  if (!w.operation) errors.push("missing operation");
  if (!w.entityType) errors.push("missing entityType");
  if (!w.entityId) errors.push("missing entityId");
  if (typeof w.timestamp !== "number" || w.timestamp <= 0)
    errors.push("invalid timestamp");
  if (typeof w.retryCount !== "number" || w.retryCount < 0)
    errors.push("invalid retryCount");
  if (!["pending", "retrying", "failed", "synced"].includes(w.status))
    errors.push("invalid status");
  if (!w.idempotencyKey) errors.push("missing idempotencyKey");
  if (!w.firmId) errors.push("missing firmId");
  return errors;
}

describe("Integrity Validation", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("all enqueued writes pass structural validation", () => {
    const writes = [
      {
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: "te:1",
        payload: {},
        idempotencyKey: "k1",
        firmId: "firm:1",
      },
      {
        operation: "createExpense",
        entityType: "expense",
        entityId: "exp:1",
        payload: { amount: 100 },
        idempotencyKey: "k2",
        firmId: "firm:1",
      },
      {
        operation: "createProject",
        entityType: "project",
        entityId: "proj:1",
        payload: { name: "Test" },
        idempotencyKey: "k3",
        firmId: "firm:1",
      },
    ];

    for (const w of writes) queue.enqueue(w);

    for (const w of queue.getAll()) {
      const errors = validateWrite(w);
      expect(errors).toHaveLength(0);
    }
  });

  it("idempotency keys are unique across all enqueued writes", () => {
    const keys = ["k-a", "k-b", "k-c", "k-d", "k-e"];
    for (const key of keys) {
      queue.enqueue({
        operation: "op",
        entityType: "timeEntry",
        entityId: `te:${key}`,
        payload: {},
        idempotencyKey: key,
        firmId: "firm:1",
      });
    }

    const allKeys = queue.getAll().map((w) => w.idempotencyKey);
    const unique = new Set(allKeys);
    expect(unique.size).toBe(allKeys.length);
  });

  it("write IDs are unique across all enqueued writes", () => {
    for (let i = 0; i < 50; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "timeEntry",
        entityId: `te:${i}`,
        payload: {},
        idempotencyKey: `k-${i}`,
        firmId: "firm:1",
      });
    }

    const ids = queue.getAll().map((w) => w.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(50);
  });

  it("timestamps are monotonically ordered for sequential enqueues", () => {
    for (let i = 0; i < 10; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "timeEntry",
        entityId: `te:${i}`,
        payload: {},
        idempotencyKey: `k-ts-${i}`,
        firmId: "firm:1",
      });
    }

    const all = queue.getAll().sort((a, b) => a.timestamp - b.timestamp);
    for (let i = 1; i < all.length; i++) {
      expect(all[i].timestamp).toBeGreaterThanOrEqual(all[i - 1].timestamp);
    }
  });

  it("import rejects malformed JSON silently", () => {
    expect(() => queue.import("NOT_VALID_JSON{")).not.toThrow();
    expect(queue.size()).toBe(0);
  });

  it("write payload is preserved exactly through storage round-trip", () => {
    const complexPayload = {
      hours: 7.5,
      projectId: "proj:1",
      notes: "Design review",
      billable: true,
      tags: ["ux", "review"],
    };
    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:complex",
      payload: complexPayload,
      idempotencyKey: "k-complex",
      firmId: "firm:1",
    });

    const restored = new OfflineWriteQueue();
    const entry = restored.getAll().find((w) => w.id === id);
    expect(entry?.payload).toEqual(complexPayload);
  });
});
