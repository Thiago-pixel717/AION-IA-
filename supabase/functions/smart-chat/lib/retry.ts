// Generic retry utilities compatible with Chat-Imob
export async function withRetry<T>(fn: () => Promise<T>, options: {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  backoffMultiplier?: number;
  retryableErrors?: string[];
} = {}): Promise<T> {
  const {
    maxRetries = 1,
    initialDelay = 500,
    maxDelay = 5000,
    backoffMultiplier = 2,
    retryableErrors = ['429', '500', '502', '503', '504', 'ECONNRESET', 'ETIMEDOUT', 'timeout']
  } = options;
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();
      if (attempt > 0) {
        // success after retry
        retryStats.recordRetry(true);
      }
      return result;
    } catch (error) {
      lastError = error;
      const msg = String((error as any)?.message || error || '');
      const isRetryable = retryableErrors.some(code => msg.includes(code));
      if (!isRetryable || attempt >= maxRetries) {
        retryStats.recordRetry(false);
        throw error;
      }
      const delay = Math.min(initialDelay * Math.pow(backoffMultiplier, attempt), maxDelay);
      await new Promise(res => setTimeout(res, delay));
    }
  }
  throw lastError as any;
}

export const retryStats = {
  totalRetries: 0,
  successfulRetries: 0,
  failedRetries: 0,
  recordRetry(success: boolean) {
    this.totalRetries++;
    if (success) this.successfulRetries++; else this.failedRetries++;
  },
  getStats() {
    const total = this.totalRetries;
    const successful = this.successfulRetries;
    const failed = this.failedRetries;
    const successRate = total > 0 ? `${((successful / total) * 100).toFixed(1)}%` : '0%';
    return { total, successful, failed, successRate };
  },
  reset() {
    this.totalRetries = 0; this.successfulRetries = 0; this.failedRetries = 0;
  }
};
