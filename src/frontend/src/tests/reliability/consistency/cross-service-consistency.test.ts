/**
 * consistency/cross-service-consistency.test.ts
 *
 * Tests that time-entry writes and billing writes have consistent entity
 * versions tracked by ConflictDetector.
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

describe("Cross-Service Consistency", () => {
  let detector: ConflictDetector;

  beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    detector = new ConflictDetector();
  });

  it("time entry and billing write track independent version numbers", () => {
    detector.setLocalVersion("timeEntry:te-1", 3);
    detector.setLocalVersion("invoice:inv-1", 7);

    expect(detector.getLocalVersion("timeEntry:te-1")).toBe(3);
    expect(detector.getLocalVersion("invoice:inv-1")).toBe(7);
  });

  it("updating time entry version does not affect billing version", () => {
    detector.setLocalVersion("timeEntry:te-1", 1);
    detector.setLocalVersion("invoice:inv-1", 1);

    detector.setLocalVersion("timeEntry:te-1", 5);

    expect(detector.getLocalVersion("invoice:inv-1")).toBe(1);
    expect(detector.getLocalVersion("timeEntry:te-1")).toBe(5);
  });

  it("detects conflict on time entry while billing entry is conflict-free", () => {
    detector.setLocalVersion("timeEntry:te-stale", 2);
    detector.setLocalVersion("invoice:inv-current", 5);

    const teConflict = detector.checkConflict("timeEntry:te-stale", 5, {}, {});
    const invConflict = detector.checkConflict(
      "invoice:inv-current",
      5,
      {},
      {},
    );

    expect(teConflict).not.toBeNull();
    expect(invConflict).toBeNull();
  });

  it("resolving a time-entry conflict does not clear billing conflicts", () => {
    detector.setLocalVersion("timeEntry:te-2", 1);
    detector.setLocalVersion("invoice:inv-2", 1);

    detector.checkConflict("timeEntry:te-2", 3, {}, {});
    detector.checkConflict("invoice:inv-2", 3, {}, {});

    expect(detector.getPendingConflicts()).toHaveLength(2);

    detector.recordResolution("timeEntry:te-2", "server_wins");

    const remaining = detector.getPendingConflicts();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].entityId).toBe("invoice:inv-2");
  });

  it("versions persist across ConflictDetector instances (shared localStorage)", () => {
    detector.setLocalVersion("project:proj-1", 10);
    detector.setLocalVersion("expense:exp-1", 4);

    const reloaded = new ConflictDetector();
    expect(reloaded.getLocalVersion("project:proj-1")).toBe(10);
    expect(reloaded.getLocalVersion("expense:exp-1")).toBe(4);
  });

  it("classifies concurrent edit when server is multiple versions ahead", () => {
    detector.setLocalVersion("timeEntry:te-concurrent", 2);
    const conflict = detector.checkConflict(
      "timeEntry:te-concurrent",
      10,
      {},
      {},
    );
    expect(conflict?.conflictType).toBe("concurrent_edit");
  });
});
