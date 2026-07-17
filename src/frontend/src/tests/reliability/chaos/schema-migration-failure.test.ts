/**
 * chaos/schema-migration-failure.test.ts
 *
 * Verifies that payload schema mismatches are detected, that failed writes
 * are quarantined, and that retry with backoff works correctly.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
import type { QueuedWrite } from "@/reliability/OfflineWriteQueue";
import { RetryManager } from "@/reliability/RetryManager";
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

class SchemaError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "SchemaError";
  }
}

/** Validator that checks for required fields on a time-entry payload. */
function validateTimeEntryPayload(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) return false;
  const p = payload as Record<string, unknown>;
  return typeof p.hours === "number" && typeof p.projectId === "string";
}

describe("Schema Migration Failure — chaos tests", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("detects schema mismatch (missing required fields)", () => {
    // Old payload format lacking `projectId`
    const malformed = { hours: 8 }; // missing projectId
    expect(validateTimeEntryPayload(malformed)).toBe(false);

    // Valid payload
    const valid = { hours: 8, projectId: "proj:1" };
    expect(validateTimeEntryPayload(valid)).toBe(true);
  });

  it("quarantines write with schema mismatch by marking it failed", async () => {
    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:malformed",
      payload: { hours: 8 }, // missing projectId — schema mismatch
      idempotencyKey: "idem-schema-bad",
      firmId: "firm:1",
    });

    const schemaValidatingExecutor = vi
      .fn()
      .mockImplementation((w: QueuedWrite) => {
        if (!validateTimeEntryPayload(w.payload)) {
          return Promise.reject(
            new SchemaError("Invalid payload: missing projectId"),
          );
        }
        return Promise.resolve({ conflict: false });
      });

    const manager = new SyncManager();
    manager.start({
      executeWrite: schemaValidatingExecutor,
      intervalMs: 99999,
    });
    const result = await manager.syncNow();

    expect(result.failed).toBe(1);
    expect(queue.getAll().find((w) => w.id === id)?.status).toBe("failed");
    manager.stop();
  });

  it("retry manager applies exponential backoff delays", () => {
    const rm = new RetryManager();
    const cfg = {
      maxRetries: 5,
      baseDelayMs: 1000,
      maxDelayMs: 30000,
      jitterMs: 0, // zero jitter for deterministic test
      retryOn: () => true,
    };

    const delay0 = rm.calculateDelay(0, cfg);
    const delay1 = rm.calculateDelay(1, cfg);
    const delay2 = rm.calculateDelay(2, cfg);

    expect(delay0).toBe(1000); // 1000 * 2^0
    expect(delay1).toBe(2000); // 1000 * 2^1
    expect(delay2).toBe(4000); // 1000 * 2^2
  });

  it("retry manager caps delay at maxDelayMs", () => {
    const rm = new RetryManager();
    const cfg = {
      maxRetries: 10,
      baseDelayMs: 1000,
      maxDelayMs: 5000,
      jitterMs: 0,
      retryOn: () => true,
    };

    const bigDelay = rm.calculateDelay(10, cfg); // would be 1024s without cap
    expect(bigDelay).toBeLessThanOrEqual(5000);
  });

  it("non-retryable 4xx errors are not retried", async () => {
    const rm = new RetryManager();
    const clientError = new Error("400 Bad Request");
    const op = vi.fn().mockRejectedValue(clientError);

    await expect(
      rm.retry(op, {
        maxRetries: 3,
        retryOn: (e) => {
          const msg = e instanceof Error ? e.message : "";
          return !msg.includes("400");
        },
      }),
    ).rejects.toThrow("400 Bad Request");

    expect(op).toHaveBeenCalledTimes(1); // called once, not retried
  });

  it("valid write succeeds after schema is corrected", async () => {
    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:corrected",
      payload: { hours: 8, projectId: "proj:1" }, // valid
      idempotencyKey: "idem-schema-good",
      firmId: "firm:1",
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(1);
    expect(queue.getAll().find((w) => w.id === id)?.status).toBe("synced");
    manager.stop();
  });
});
