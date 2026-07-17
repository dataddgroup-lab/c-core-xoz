/**
 * offline/conflict-resolution.test.ts
 *
 * Tests the full conflict detection and resolution flow:
 * - server_wins resolution
 * - client_wins resolution
 * - manual resolution (pending conflict remains)
 */

import { ConflictDetector } from "@/reliability/ConflictDetector";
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

describe("Conflict Detection & Resolution", () => {
  let detector: ConflictDetector;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    detector = new ConflictDetector();
  });

  it("detects a conflict when server version is higher than local", () => {
    detector.setLocalVersion("timeEntry:te-stale", 2);
    const conflict = detector.checkConflict(
      "timeEntry:te-stale",
      5,
      { hours: 8, notes: "My edit" },
      { hours: 6, notes: "Server edit", updatedBy: "Alice" },
    );

    expect(conflict).not.toBeNull();
    expect(conflict?.localVersion).toBe(2);
    expect(conflict?.serverVersion).toBe(5);
  });

  it("classifies stale write (server version exactly one ahead)", () => {
    detector.setLocalVersion("project:proj-stale", 4);
    const conflict = detector.checkConflict("project:proj-stale", 4, {}, {});
    // Local 4 >= server 4 → no conflict
    expect(conflict).toBeNull();

    // Reset: local 3, server 4
    detector.setLocalVersion("project:proj-stale", 3);
    const c2 = detector.checkConflict("project:proj-stale", 4, {}, {});
    expect(c2?.conflictType).toBe("stale_write");
  });

  it("server_wins resolution clears the conflict", () => {
    detector.setLocalVersion("invoice:inv-conflict", 1);
    detector.checkConflict("invoice:inv-conflict", 3, {}, {});

    expect(detector.getPendingConflicts()).toHaveLength(1);
    detector.recordResolution("invoice:inv-conflict", "server_wins");
    expect(detector.getPendingConflicts()).toHaveLength(0);
  });

  it("client_wins resolution clears the conflict", () => {
    detector.setLocalVersion("expense:exp-conflict", 2);
    detector.checkConflict("expense:exp-conflict", 4, {}, {});

    expect(detector.getPendingConflicts()).toHaveLength(1);
    detector.recordResolution("expense:exp-conflict", "client_wins");
    expect(detector.getPendingConflicts()).toHaveLength(0);
  });

  it("manual resolution keeps the conflict in pending state", () => {
    detector.setLocalVersion("project:proj-manual", 1);
    detector.checkConflict("project:proj-manual", 5, {}, {});

    detector.recordResolution("project:proj-manual", "manual");
    // Manual means the user must decide later — conflict stays pending
    expect(detector.getPendingConflicts()).toHaveLength(1);
  });

  it("clearConflict removes a specific conflict without affecting others", () => {
    detector.setLocalVersion("timeEntry:te-a", 1);
    detector.setLocalVersion("timeEntry:te-b", 1);
    detector.setLocalVersion("timeEntry:te-c", 1);

    detector.checkConflict("timeEntry:te-a", 3, {}, {});
    detector.checkConflict("timeEntry:te-b", 3, {}, {});
    detector.checkConflict("timeEntry:te-c", 3, {}, {});

    expect(detector.getPendingConflicts()).toHaveLength(3);
    detector.clearConflict("timeEntry:te-b");
    expect(detector.getPendingConflicts()).toHaveLength(2);
    expect(detector.getPendingConflicts().map((c) => c.entityId)).not.toContain(
      "timeEntry:te-b",
    );
  });

  it("conflict contains both local and server data for comparison", () => {
    const localData = { hours: 8, notes: "My version" };
    const serverData = { hours: 6, notes: "Server version", updatedBy: "Bob" };

    detector.setLocalVersion("timeEntry:te-compare", 1);
    const conflict = detector.checkConflict(
      "timeEntry:te-compare",
      3,
      localData,
      serverData,
    );

    expect(conflict?.localData).toEqual(localData);
    expect(conflict?.serverData).toEqual(serverData);
  });

  it("conflicts persist across detector instances (localStorage)", () => {
    detector.setLocalVersion("project:proj-persist", 2);
    detector.checkConflict("project:proj-persist", 5, {}, {});

    const reloaded = new ConflictDetector();
    expect(reloaded.getPendingConflicts()).toHaveLength(1);
  });
});
