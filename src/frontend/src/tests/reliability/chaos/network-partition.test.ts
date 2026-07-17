/**
 * chaos/network-partition.test.ts
 *
 * Verifies circuit breaker behavior during a network partition:
 * - Opens after the failure threshold
 * - Blocks requests when open
 * - Transitions to half-open after the timeout
 * - Closes on success from half-open
 */

import {
  CircuitBreakerClient,
  CircuitOpenError,
} from "@/reliability/CircuitBreakerClient";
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

describe("Network Partition — circuit breaker", () => {
  let cb: CircuitBreakerClient;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    cb = new CircuitBreakerClient();
  });

  it("opens the circuit after exceeding the failure threshold", async () => {
    const failing = vi.fn().mockRejectedValue(new Error("network error"));
    const cfg = { failureThreshold: 3, successThreshold: 1, timeoutMs: 5000 };

    for (let i = 0; i < 3; i++) {
      await expect(cb.execute("api", failing, cfg)).rejects.toThrow(
        "network error",
      );
    }

    const status = cb.getStatus("api");
    expect(status.state).toBe("open");
    expect(status.failureCount).toBe(3);
  });

  it("blocks requests immediately when circuit is open", async () => {
    cb.forceOpen("api");
    const op = vi.fn().mockResolvedValue("ok");

    await expect(
      cb.execute("api", op, {
        failureThreshold: 3,
        successThreshold: 1,
        timeoutMs: 9999999,
      }),
    ).rejects.toThrow(CircuitOpenError);

    // The operation should not have been called at all
    expect(op).not.toHaveBeenCalled();
  });

  it("transitions to half-open after the timeout elapses", async () => {
    cb.forceOpen("api");

    // Back-date the openedAt so the timeout appears elapsed
    const status = cb.getStatus("api");
    status.openedAt = Date.now() - 10_000;

    const succeeding = vi.fn().mockResolvedValue("ok");
    const result = await cb.execute("api", succeeding, {
      failureThreshold: 3,
      successThreshold: 1,
      timeoutMs: 5_000,
    });

    expect(result).toBe("ok");
    // Circuit should now be closed again after one success
    expect(cb.getStatus("api").state).toBe("closed");
  });

  it("returns to open if the half-open probe fails", async () => {
    cb.forceOpen("api");
    const status = cb.getStatus("api");
    status.openedAt = Date.now() - 10_000;

    const stillFailing = vi
      .fn()
      .mockRejectedValue(new Error("still partitioned"));

    await expect(
      cb.execute("api", stillFailing, {
        failureThreshold: 3,
        successThreshold: 1,
        timeoutMs: 5_000,
      }),
    ).rejects.toThrow();

    expect(cb.getStatus("api").state).toBe("open");
  });

  it("getAllStatuses returns an entry per named circuit", async () => {
    cb.forceOpen("billing");
    cb.forceOpen("payroll");
    const statuses = cb.getAllStatuses();
    expect(statuses.billing.state).toBe("open");
    expect(statuses.payroll.state).toBe("open");
  });

  it("reset() clears a circuit back to closed", () => {
    cb.forceOpen("api");
    cb.reset("api");
    expect(cb.getStatus("api").state).toBe("closed");
    expect(cb.getStatus("api").failureCount).toBe(0);
  });
});
