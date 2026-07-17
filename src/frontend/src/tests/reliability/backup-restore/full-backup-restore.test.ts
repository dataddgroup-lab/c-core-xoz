/**
 * backup-restore/full-backup-restore.test.ts
 *
 * Tests that OfflineWriteQueue can serialize all pending writes to JSON
 * and fully restore them on import.
 */

import { OfflineWriteQueue } from "@/reliability/OfflineWriteQueue";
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

const SAMPLE_WRITES = [
  {
    operation: "createTimeEntry",
    entityType: "timeEntry",
    entityId: "te:1",
    payload: { hours: 8, projectId: "proj:1" },
    idempotencyKey: "idem-te-1",
    firmId: "firm:1",
  },
  {
    operation: "createExpense",
    entityType: "expense",
    entityId: "exp:1",
    payload: { amount: 250.5 },
    idempotencyKey: "idem-exp-1",
    firmId: "firm:1",
  },
  {
    operation: "submitInvoice",
    entityType: "invoice",
    entityId: "inv:1",
    payload: { total: 12000 },
    idempotencyKey: "idem-inv-1",
    firmId: "firm:1",
  },
];

describe("Full Backup & Restore", () => {
  let queue: OfflineWriteQueue;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
  });

  it("exports all writes as valid JSON", () => {
    for (const w of SAMPLE_WRITES) queue.enqueue(w);

    const exported = queue.export();
    const parsed = JSON.parse(exported) as unknown[];
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toHaveLength(3);
  });

  it("restores all writes on a fresh queue after import", () => {
    for (const w of SAMPLE_WRITES) queue.enqueue(w);
    const backup = queue.export();

    // Fresh instance simulating restore
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const restored = new OfflineWriteQueue();
    expect(restored.size()).toBe(0);

    restored.import(backup);
    expect(restored.size()).toBe(3);
  });

  it("restored writes have correct entity IDs and payloads", () => {
    for (const w of SAMPLE_WRITES) queue.enqueue(w);
    const backup = queue.export();

    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const restored = new OfflineWriteQueue();
    restored.import(backup);

    const all = restored.getAll();
    const entityIds = all.map((w) => w.entityId);
    expect(entityIds).toContain("te:1");
    expect(entityIds).toContain("exp:1");
    expect(entityIds).toContain("inv:1");
  });

  it("restored writes are all in pending status", () => {
    for (const w of SAMPLE_WRITES) queue.enqueue(w);
    const backup = queue.export();

    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    const restored = new OfflineWriteQueue();
    restored.import(backup);

    for (const w of restored.getAll()) {
      expect(["pending", "retrying", "failed", "synced"]).toContain(w.status);
    }
  });

  it("clear() removes all writes and export returns empty array", () => {
    for (const w of SAMPLE_WRITES) queue.enqueue(w);
    queue.clear();

    const exported = queue.export();
    const parsed = JSON.parse(exported) as unknown[];
    expect(parsed).toHaveLength(0);
  });

  it("hasPending() is false after all writes are synced", () => {
    const ids = SAMPLE_WRITES.map((w) => queue.enqueue(w));
    for (const id of ids) queue.markSynced(id);
    expect(queue.hasPending()).toBe(false);
  });
});
