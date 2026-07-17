/**
 * offline/offline-time-entry.test.ts
 *
 * Tests that time entries written while offline are queued, that they
 * survive session persistence, and that conflicts are detected on sync.
 */

import { ConflictDetector } from "@/reliability/ConflictDetector";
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

describe("Offline Time Entry", () => {
  let queue: OfflineWriteQueue;
  let detector: ConflictDetector;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    queue = new OfflineWriteQueue();
    detector = new ConflictDetector();
  });

  it("time entries are queued while offline", () => {
    const entries = [
      { projectId: "proj:1", hours: 3, date: "2026-03-01", billable: true },
      { projectId: "proj:2", hours: 5, date: "2026-03-01", billable: false },
    ];

    for (const [i, entry] of entries.entries()) {
      queue.enqueue({
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: `te:offline:${i}`,
        payload: entry,
        idempotencyKey: `offline-te-${i}`,
        firmId: "firm:1",
      });
    }

    expect(queue.getPending()).toHaveLength(2);
  });

  it("offline time entries persist across session reload", () => {
    queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:session",
      payload: { hours: 8, projectId: "proj:3", date: "2026-03-05" },
      idempotencyKey: "offline-te-session",
      firmId: "firm:1",
    });

    // Simulate page reload
    const reloaded = new OfflineWriteQueue();
    expect(reloaded.getPending()).toHaveLength(1);
    expect(reloaded.getPending()[0].entityId).toBe("te:session");
  });

  it("syncs all offline time entries when back online", async () => {
    for (let i = 0; i < 5; i++) {
      queue.enqueue({
        operation: "createTimeEntry",
        entityType: "timeEntry",
        entityId: `te:sync:${i}`,
        payload: { hours: i + 1, projectId: "proj:1" },
        idempotencyKey: `offline-te-sync-${i}`,
        firmId: "firm:1",
      });
    }

    // Go online
    Object.defineProperty(globalThis.navigator, "onLine", {
      value: true,
      writable: true,
    });

    const executor = vi.fn().mockResolvedValue({ conflict: false });
    const manager = new SyncManager();
    manager.start({ executeWrite: executor, intervalMs: 99999 });
    const result = await manager.syncNow();

    expect(result.synced).toBe(5);
    expect(result.failed).toBe(0);
    manager.stop();
  });

  it("conflict is detected when server version is ahead of local", () => {
    const entityId = "timeEntry:te:concurrent";
    detector.setLocalVersion(entityId, 3);

    const localData = { hours: 8, projectId: "proj:1" };
    const serverData = {
      hours: 6,
      projectId: "proj:1",
      updatedBy: "other-user",
    };
    const conflict = detector.checkConflict(entityId, 7, localData, serverData);

    expect(conflict).not.toBeNull();
    expect(conflict?.conflictType).toBe("concurrent_edit");
    expect(conflict?.localVersion).toBe(3);
    expect(conflict?.serverVersion).toBe(7);
  });

  it("no conflict when local version matches server version", () => {
    const entityId = "timeEntry:te:match";
    detector.setLocalVersion(entityId, 5);

    const conflict = detector.checkConflict(entityId, 5, {}, {});
    expect(conflict).toBeNull();
  });

  it("offline entry payload is preserved correctly", () => {
    const payload = {
      hours: 2.5,
      projectId: "proj:spec",
      notes: "Client call",
      billable: true,
      date: "2026-03-10",
    };
    const id = queue.enqueue({
      operation: "createTimeEntry",
      entityType: "timeEntry",
      entityId: "te:payload",
      payload,
      idempotencyKey: "offline-te-payload",
      firmId: "firm:1",
    });

    const reloaded = new OfflineWriteQueue();
    const entry = reloaded.getAll().find((w: QueuedWrite) => w.id === id);
    expect(entry?.payload).toEqual(payload);
  });
});
