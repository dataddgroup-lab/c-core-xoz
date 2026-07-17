/**
 * Reliability layer — barrel exports.
 * Import from '@/reliability' for all reliability primitives.
 */

// Core modules
export {
  OfflineWriteQueue,
  writeQueue,
  writeQueue as default,
} from "./OfflineWriteQueue";

export {
  RetryManager,
  retryManager,
} from "./RetryManager";

export {
  ConflictDetector,
  conflictDetector,
} from "./ConflictDetector";

export {
  SyncManager,
  syncManager,
} from "./SyncManager";

export {
  CircuitBreakerClient,
  CircuitOpenError,
  circuitBreaker,
} from "./CircuitBreakerClient";

// Types
export type { QueuedWrite } from "./OfflineWriteQueue";
export type { RetryConfig } from "./RetryManager";
export type { ConflictInfo, ConflictResolution } from "./ConflictDetector";
export type { SyncStatus, SyncResult, SyncManagerOptions } from "./SyncManager";
export type {
  CircuitState,
  CircuitConfig,
  CircuitStatus,
} from "./CircuitBreakerClient";
