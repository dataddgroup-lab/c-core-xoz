/**
 * chaos/deployment-rollback.test.ts
 *
 * Verifies that the circuit breaker can be force-opened to simulate a
 * deployment that triggers a rollback, and that offline mode activates
 * correctly when the backend is unavailable.
 */

import {
  CircuitBreakerClient,
  CircuitOpenError,
} from "@/reliability/CircuitBreakerClient";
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

describe("Deployment Rollback — chaos tests", () => {
  let cb: CircuitBreakerClient;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    cb = new CircuitBreakerClient();
  });

  it("force-opening the circuit blocks all requests immediately", async () => {
    cb.forceOpen("backend");
    const op = vi.fn().mockResolvedValue("ok");

    await expect(
      cb.execute("backend", op, {
        failureThreshold: 5,
        successThreshold: 2,
        timeoutMs: 30000,
      }),
    ).rejects.toThrow(CircuitOpenError);

    expect(op).not.toHaveBeenCalled();
  });

  it("SyncManager enters error state when all writes fail (backend rollback)", async () => {
    const queue = new OfflineWriteQueue();
    queue.enqueue({
      operation: "createInvoice",
      entityType: "invoice",
      entityId: "inv:rollback",
      payload: { total: 5000 },
      idempotencyKey: "idem-rollback-1",
      firmId: "firm:1",
    });

    const alwaysFailing = vi
      .fn()
      .mockRejectedValue(new Error("503 Service Unavailable"));
    const statusChanges: string[] = [];
    const manager = new SyncManager();
    manager.start({
      executeWrite: alwaysFailing,
      onStatusChange: (s) => statusChanges.push(s),
      intervalMs: 99999,
    });

    const result = await manager.syncNow();
    expect(result.failed).toBe(1);
    expect(manager.getStatus()).toBe("error");
    manager.stop();
  });

  it("circuit can be force-closed after rollback is resolved", () => {
    cb.forceOpen("backend");
    expect(cb.getStatus("backend").state).toBe("open");

    cb.forceClose("backend");
    expect(cb.getStatus("backend").state).toBe("closed");
    expect(cb.getStatus("backend").failureCount).toBe(0);
  });

  it("setOnline(false) transitions SyncManager to offline status", () => {
    const manager = new SyncManager();
    manager.start({ intervalMs: 99999 });
    manager.setOnline(false);
    expect(manager.getStatus()).toBe("offline");
    manager.stop();
  });

  it("setOnline(true) triggers a sync if pending writes exist", async () => {
    const queue = new OfflineWriteQueue();
    queue.enqueue({
      operation: "createProject",
      entityType: "project",
      entityId: "proj:after-rollback",
      payload: {},
      idempotencyKey: "idem-online-trigger",
      firmId: "firm:1",
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    manager.setOnline(false);
    manager.setOnline(true);

    // Allow the micro-task queue to run
    await new Promise((r) => setTimeout(r, 50));
    expect(executor).toHaveBeenCalled();
    manager.stop();
  });
});
