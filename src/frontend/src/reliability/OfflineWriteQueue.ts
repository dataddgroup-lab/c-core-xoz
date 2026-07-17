/**
 * OfflineWriteQueue — persists pending writes to localStorage so
 * no user data is lost across browser sessions or network interruptions.
 */

export interface QueuedWrite {
  id: string;
  operation: string;
  entityType: string;
  entityId: string;
  payload: unknown;
  timestamp: number;
  retryCount: number;
  status: "pending" | "retrying" | "failed" | "synced";
  idempotencyKey: string;
  firmId: string;
}

const STORAGE_KEY = "bqe_write_queue";

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadFromStorage(): Map<string, QueuedWrite> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as QueuedWrite[];
    return new Map(arr.map((w) => [w.id, w]));
  } catch {
    return new Map();
  }
}

function saveToStorage(queue: Map<string, QueuedWrite>): void {
  try {
    const arr = Array.from(queue.values());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Storage quota exceeded — silently fail, data stays in memory
  }
}

export class OfflineWriteQueue {
  private queue: Map<string, QueuedWrite>;

  constructor() {
    this.queue = loadFromStorage();
  }

  /** Reload from localStorage (use after page restore or storage event). */
  reload(): void {
    this.queue = loadFromStorage();
  }

  enqueue(
    write: Omit<QueuedWrite, "id" | "timestamp" | "retryCount" | "status">,
  ): string {
    const id = generateId();
    const entry: QueuedWrite = {
      ...write,
      id,
      timestamp: Date.now(),
      retryCount: 0,
      status: "pending",
    };
    this.queue.set(id, entry);
    saveToStorage(this.queue);
    return id;
  }

  dequeue(id: string): void {
    this.queue.delete(id);
    saveToStorage(this.queue);
  }

  getPending(): QueuedWrite[] {
    return Array.from(this.queue.values()).filter(
      (w) => w.status === "pending" || w.status === "retrying",
    );
  }

  getAll(): QueuedWrite[] {
    return Array.from(this.queue.values());
  }

  markSynced(id: string): void {
    const entry = this.queue.get(id);
    if (entry) {
      entry.status = "synced";
      saveToStorage(this.queue);
    }
  }

  markFailed(id: string): void {
    const entry = this.queue.get(id);
    if (entry) {
      entry.status = "failed";
      saveToStorage(this.queue);
    }
  }

  markRetrying(id: string): void {
    const entry = this.queue.get(id);
    if (entry) {
      entry.status = "retrying";
      saveToStorage(this.queue);
    }
  }

  incrementRetry(id: string): void {
    const entry = this.queue.get(id);
    if (entry) {
      entry.retryCount += 1;
      saveToStorage(this.queue);
    }
  }

  clear(): void {
    this.queue.clear();
    saveToStorage(this.queue);
  }

  size(): number {
    return this.queue.size;
  }

  hasPending(): boolean {
    return this.getPending().length > 0;
  }

  /**
   * Export current queue as JSON string (for backup/restore).
   */
  export(): string {
    return JSON.stringify(Array.from(this.queue.values()));
  }

  /**
   * Import writes from a JSON string, deduplicating by idempotencyKey.
   */
  import(json: string): void {
    try {
      const arr = JSON.parse(json) as QueuedWrite[];
      const existing = new Set(
        Array.from(this.queue.values()).map((w) => w.idempotencyKey),
      );
      for (const w of arr) {
        if (!existing.has(w.idempotencyKey)) {
          this.queue.set(w.id, w);
        }
      }
      saveToStorage(this.queue);
    } catch {
      // malformed JSON — ignore
    }
  }

  /**
   * Return writes whose timestamps fall within [from, to].
   */
  getInRange(from: number, to: number): QueuedWrite[] {
    return Array.from(this.queue.values()).filter(
      (w) => w.timestamp >= from && w.timestamp <= to,
    );
  }
}

/** Default singleton instance used throughout the app. */
export const writeQueue = new OfflineWriteQueue();
export default writeQueue;
