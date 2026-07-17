/**
 * RetryManager — exponential backoff with jitter for backend calls.
 * Handles transient failures gracefully without flooding the server.
 */

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterMs: number;
  retryOn: (error: unknown) => boolean;
  onRetry?: (attempt: number, error: unknown, delayMs: number) => void;
}

const DEFAULT_CONFIG: RetryConfig = {
  maxRetries: 5,
  baseDelayMs: 1000,
  maxDelayMs: 30_000,
  jitterMs: 500,
  retryOn: (error: unknown) => defaultRetryPredicate(error),
};

/**
 * Determines if an error is retryable.
 * - Network errors: yes
 * - 5xx HTTP errors: yes
 * - Timeouts: yes
 * - 4xx HTTP errors: no (client fault)
 * - Unknown errors: yes (fail-safe)
 */
function defaultRetryPredicate(error: unknown): boolean {
  if (error instanceof TypeError && error.message.includes("fetch"))
    return true;
  if (error instanceof DOMException && error.name === "AbortError")
    return false;
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    // Timeout signals
    if (msg.includes("timeout") || msg.includes("timed out")) return true;
    // Network unreachable
    if (msg.includes("network") || msg.includes("failed to fetch")) return true;
    // HTTP status codes embedded in message
    const statusMatch = msg.match(/\b([45]\d{2})\b/);
    if (statusMatch) {
      const status = Number.parseInt(statusMatch[1], 10);
      return status >= 500; // 5xx retryable, 4xx not
    }
  }
  // ICP/canister rejection codes
  if (typeof error === "object" && error !== null && "reject_code" in error) {
    const code = (error as { reject_code: number }).reject_code;
    // Reject codes 4 (CANISTER_REJECT) and 5 (CANISTER_ERROR) are transient
    return code === 4 || code === 5;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RetryManager {
  /**
   * Calculate delay for a given attempt using exponential backoff + jitter.
   */
  calculateDelay(attempt: number, config: RetryConfig): number {
    const expo = config.baseDelayMs * 2 ** attempt;
    const jitter = Math.random() * config.jitterMs;
    return Math.min(expo + jitter, config.maxDelayMs);
  }

  isRetryable(error: unknown): boolean {
    return defaultRetryPredicate(error);
  }

  async retry<T>(
    operation: () => Promise<T>,
    config?: Partial<RetryConfig>,
  ): Promise<T> {
    const cfg: RetryConfig = { ...DEFAULT_CONFIG, ...config };
    let lastError: unknown;

    for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (err) {
        lastError = err;

        // Last attempt — surface the error
        if (attempt === cfg.maxRetries) break;

        // Non-retryable errors bubble immediately
        if (!cfg.retryOn(err)) throw err;

        const delayMs = this.calculateDelay(attempt, cfg);
        cfg.onRetry?.(attempt + 1, err, delayMs);
        await sleep(delayMs);
      }
    }

    throw lastError;
  }
}

/** Default singleton instance. */
export const retryManager = new RetryManager();
export default retryManager;
