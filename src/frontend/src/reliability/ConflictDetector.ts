/**
 * ConflictDetector — detects version conflicts between local and server state.
 * Uses an in-memory version cache backed by localStorage.
 */

export interface ConflictInfo {
  entityId: string;
  entityType: string;
  localVersion: number;
  serverVersion: number;
  localData: unknown;
  serverData: unknown;
  detectedAt: number;
  conflictType: "concurrent_edit" | "stale_write" | "version_mismatch";
}

export type ConflictResolution = "server_wins" | "client_wins" | "manual";

const VERSION_CACHE_KEY = "bqe_entity_versions";
const CONFLICT_LOG_KEY = "bqe_conflicts";

function loadVersionCache(): Map<string, number> {
  try {
    const raw = localStorage.getItem(VERSION_CACHE_KEY);
    if (!raw) return new Map();
    const obj = JSON.parse(raw) as Record<string, number>;
    return new Map(Object.entries(obj));
  } catch {
    return new Map();
  }
}

function saveVersionCache(cache: Map<string, number>): void {
  try {
    const obj: Record<string, number> = {};
    cache.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(VERSION_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // quota — stay silent
  }
}

function loadConflicts(): Map<string, ConflictInfo> {
  try {
    const raw = localStorage.getItem(CONFLICT_LOG_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as ConflictInfo[];
    return new Map(arr.map((c) => [c.entityId, c]));
  } catch {
    return new Map();
  }
}

function saveConflicts(conflicts: Map<string, ConflictInfo>): void {
  try {
    localStorage.setItem(
      CONFLICT_LOG_KEY,
      JSON.stringify(Array.from(conflicts.values())),
    );
  } catch {
    // quota — stay silent
  }
}

function classifyConflict(
  localVersion: number,
  serverVersion: number,
): ConflictInfo["conflictType"] {
  if (serverVersion > localVersion + 1) return "concurrent_edit";
  if (serverVersion === localVersion) return "stale_write";
  return "version_mismatch";
}

export class ConflictDetector {
  private versionCache: Map<string, number>;
  private pendingConflicts: Map<string, ConflictInfo>;
  private resolutions: Map<string, ConflictResolution> = new Map();

  constructor() {
    this.versionCache = loadVersionCache();
    this.pendingConflicts = loadConflicts();
  }

  /** Reload caches from storage (after page restore). */
  reload(): void {
    this.versionCache = loadVersionCache();
    this.pendingConflicts = loadConflicts();
  }

  getLocalVersion(entityId: string): number {
    return this.versionCache.get(entityId) ?? 0;
  }

  setLocalVersion(entityId: string, version: number): void {
    this.versionCache.set(entityId, version);
    saveVersionCache(this.versionCache);
  }

  /**
   * Compare local cached version against the server version.
   * Returns a ConflictInfo when a conflict is detected, or null when safe.
   */
  checkConflict(
    entityId: string,
    serverVersion: number,
    localData: unknown,
    serverData: unknown,
  ): ConflictInfo | null {
    const localVersion = this.getLocalVersion(entityId);
    if (localVersion === 0 || localVersion >= serverVersion) return null;

    const entityType = String(entityId).split(":")[0] ?? "unknown";
    const conflict: ConflictInfo = {
      entityId,
      entityType,
      localVersion,
      serverVersion,
      localData,
      serverData,
      detectedAt: Date.now(),
      conflictType: classifyConflict(localVersion, serverVersion),
    };

    this.pendingConflicts.set(entityId, conflict);
    saveConflicts(this.pendingConflicts);
    return conflict;
  }

  recordResolution(entityId: string, resolution: ConflictResolution): void {
    this.resolutions.set(entityId, resolution);
    if (resolution !== "manual") {
      this.clearConflict(entityId);
    }
  }

  getPendingConflicts(): ConflictInfo[] {
    return Array.from(this.pendingConflicts.values());
  }

  clearConflict(entityId: string): void {
    this.pendingConflicts.delete(entityId);
    saveConflicts(this.pendingConflicts);
  }

  clearAll(): void {
    this.pendingConflicts.clear();
    this.versionCache.clear();
    saveConflicts(this.pendingConflicts);
    saveVersionCache(this.versionCache);
  }
}

/** Default singleton instance. */
export const conflictDetector = new ConflictDetector();
export default conflictDetector;
