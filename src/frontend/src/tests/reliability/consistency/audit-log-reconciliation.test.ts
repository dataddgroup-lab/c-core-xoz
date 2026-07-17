/**
 * consistency/audit-log-reconciliation.test.ts
 *
 * Tests that every queued write carries enough metadata for an audit log
 * entry and that all queued writes can be reconciled against the expected
 * set of audit events.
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

interface AuditEntry {
  idempotencyKey: string;
  operation: string;
  entityType: string;
  entityId: string;
  firmId: string;
  timestamp: number;
}

function buildAuditEntry(w: QueuedWrite): AuditEntry {
  return {
    idempotencyKey: w.idempotencyKey,
    operation: w.operation,
    entityType: w.entityType,
    entityId: w.entityId,
    firmId: w.firmId,
    timestamp: w.timestamp,
  };
}

function reconcile(
  writes: QueuedWrite[],
  auditLog: AuditEntry[],
): { missing: QueuedWrite[]; matched: AuditEntry[] } {
  const auditKeys = new Set(auditLog.map((e) => e.idempotencyKey));
  const missing = writes.filter((w) => !auditKeys.has(w.idempotencyKey));
  const matched = auditLog.filter((e) =>
    writes.some((w) => w.idempotencyKey === e.idempotencyKey),
  );
  return { missing, matched };
}

describe("Audit Log Reconciliation", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("every queued write produces a complete audit entry", () => {
    const writes = [
      {
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: "te:1",
        payload: {},
        idempotencyKey: "ak1",
        firmId: "firm:1",
      },
      {
        operation: "createExpense",
        entityType: "expense",
        entityId: "exp:1",
        payload: {},
        idempotencyKey: "ak2",
        firmId: "firm:1",
      },
    ];

    for (const w of writes) queue.enqueue(w);

    const auditLog = queue.getAll().map(buildAuditEntry);
    expect(auditLog).toHaveLength(2);

    for (const entry of auditLog) {
      expect(entry.idempotencyKey).toBeTruthy();
      expect(entry.operation).toBeTruthy();
      expect(entry.entityType).toBeTruthy();
      expect(entry.entityId).toBeTruthy();
      expect(entry.firmId).toBeTruthy();
      expect(entry.timestamp).toBeGreaterThan(0);
    }
  });

  it("reconciliation finds no missing writes when all are logged", () => {
    for (let i = 0; i < 5; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "project",
        entityId: `proj:${i}`,
        payload: {},
        idempotencyKey: `ak-rec-${i}`,
        firmId: "firm:1",
      });
    }

    const writes = queue.getAll();
    const auditLog = writes.map(buildAuditEntry);
    const { missing } = reconcile(writes, auditLog);

    expect(missing).toHaveLength(0);
  });

  it("reconciliation identifies writes missing from the audit log", () => {
    for (let i = 0; i < 3; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "timeEntry",
        entityId: `te:${i}`,
        payload: {},
        idempotencyKey: `ak-missing-${i}`,
        firmId: "firm:1",
      });
    }

    const writes = queue.getAll();
    // Only log 2 of the 3 writes
    const partialLog = writes.slice(0, 2).map(buildAuditEntry);
    const { missing } = reconcile(writes, partialLog);

    expect(missing).toHaveLength(1);
    expect(missing[0].idempotencyKey).toBe("ak-missing-2");
  });

  it("reconciliation matches all audit entries to their write", () => {
    for (let i = 0; i < 4; i++) {
      queue.enqueue({
        operation: "createExpense",
        entityType: "expense",
        entityId: `exp:${i}`,
        payload: { amount: i * 100 },
        idempotencyKey: `ak-match-${i}`,
        firmId: "firm:1",
      });
    }

    const writes = queue.getAll();
    const auditLog = writes.map(buildAuditEntry);
    const { matched } = reconcile(writes, auditLog);

    expect(matched).toHaveLength(4);
  });

  it("idempotency keys in audit log are unique (immutability check)", () => {
    for (let i = 0; i < 6; i++) {
      queue.enqueue({
        operation: "op",
        entityType: "invoice",
        entityId: `inv:${i}`,
        payload: {},
        idempotencyKey: `ak-uniq-${i}`,
        firmId: "firm:1",
      });
    }

    const auditLog = queue.getAll().map(buildAuditEntry);
    const keys = auditLog.map((e) => e.idempotencyKey);
    const unique = new Set(keys);
    expect(unique.size).toBe(keys.length);
  });
});
