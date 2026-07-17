/**
 * CircuitBreakerClient — prevents cascading failures by short-circuiting
 * calls to a degraded backend. Persists state across page reloads.
 */

export type CircuitState = "closed" | "open" | "half-open";

export interface CircuitConfig {
  name: string;
  failureThreshold: number;
  successThreshold: number;
  timeoutMs: number;
}

export interface CircuitStatus {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureAt: number | null;
  openedAt: number | null;
}

export class CircuitOpenError extends Error {
  constructor(name: string) {
    super(`Circuit '${name}' is open — backend is degraded, request blocked`);
    this.name = "CircuitOpenError";
  }
}

const STORAGE_KEY = "bqe_circuit_breakers";

const DEFAULT_CONFIG: Omit<CircuitConfig, "name"> = {
  failureThreshold: 5,
  successThreshold: 2,
  timeoutMs: 30_000,
};

function loadCircuits(): Map<string, CircuitStatus> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const obj = JSON.parse(raw) as Record<string, CircuitStatus>;
    return new Map(Object.entries(obj));
  } catch {
    return new Map();
  }
}

function saveCircuits(circuits: Map<string, CircuitStatus>): void {
  try {
    const obj: Record<string, CircuitStatus> = {};
    circuits.forEach((v, k) => {
      obj[k] = v;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // quota — stay silent
  }
}

function defaultStatus(): CircuitStatus {
  return {
    state: "closed",
    failureCount: 0,
    successCount: 0,
    lastFailureAt: null,
    openedAt: null,
  };
}

export class CircuitBreakerClient {
  private circuits: Map<string, CircuitStatus>;

  constructor() {
    this.circuits = loadCircuits();
  }

  private getOrCreate(name: string): CircuitStatus {
    if (!this.circuits.has(name)) {
      this.circuits.set(name, defaultStatus());
    }
    return this.circuits.get(name)!;
  }

  private save(): void {
    saveCircuits(this.circuits);
  }

  async execute<T>(
    name: string,
    operation: () => Promise<T>,
    config?: Partial<CircuitConfig>,
  ): Promise<T> {
    const cfg: CircuitConfig = { ...DEFAULT_CONFIG, name, ...config };
    const status = this.getOrCreate(name);
    const now = Date.now();

    // Transition open → half-open after timeout
    if (status.state === "open") {
      const elapsed = status.openedAt
        ? now - status.openedAt
        : Number.POSITIVE_INFINITY;
      if (elapsed >= cfg.timeoutMs) {
        status.state = "half-open";
        status.successCount = 0;
        this.save();
      } else {
        throw new CircuitOpenError(name);
      }
    }

    try {
      const result = await operation();

      // Record success
      if (status.state === "half-open") {
        status.successCount += 1;
        if (status.successCount >= cfg.successThreshold) {
          // Fully recovered
          status.state = "closed";
          status.failureCount = 0;
          status.openedAt = null;
        }
      } else {
        // Reset failure streak on any success
        status.failureCount = 0;
      }
      this.save();
      return result;
    } catch (err) {
      status.failureCount += 1;
      status.lastFailureAt = now;

      if (
        status.state === "half-open" ||
        status.failureCount >= cfg.failureThreshold
      ) {
        status.state = "open";
        status.openedAt = now;
        status.successCount = 0;
      }
      this.save();
      throw err;
    }
  }

  getStatus(name: string): CircuitStatus {
    return this.getOrCreate(name);
  }

  getAllStatuses(): Record<string, CircuitStatus> {
    const obj: Record<string, CircuitStatus> = {};
    this.circuits.forEach((v, k) => {
      obj[k] = v;
    });
    return obj;
  }

  forceOpen(name: string): void {
    const status = this.getOrCreate(name);
    status.state = "open";
    status.openedAt = Date.now();
    this.save();
  }

  forceClose(name: string): void {
    const status = this.getOrCreate(name);
    status.state = "closed";
    status.failureCount = 0;
    status.openedAt = null;
    this.save();
  }

  reset(name: string): void {
    this.circuits.set(name, defaultStatus());
    this.save();
  }
}

/** Default singleton instance. */
export const circuitBreaker = new CircuitBreakerClient();
export default circuitBreaker;
