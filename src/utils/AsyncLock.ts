/**
 * Simple async mutual-exclusion lock.
 *
 * Guarantees that only one async critical section runs at a time.
 * Callers queue up and are served in FIFO order, preventing starvation.
 *
 * Usage:
 *   const lock = new AsyncLock();
 *   const result = await lock.withLock(async () => { ... });
 */
export class AsyncLock {
  private locked = false;
  private readonly queue: Array<() => void> = [];

  /** Acquire the lock. Resolves immediately if free, otherwise queues. */
  acquire(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.locked) {
        this.locked = true;
        resolve();
      } else {
        this.queue.push(resolve);
      }
    });
  }

  /** Release the lock and wake the next queued waiter if any. */
  release(): void {
    const next = this.queue.shift();
    if (next) {
      next();
    } else {
      this.locked = false;
    }
  }

  /** Convenience wrapper: acquires, runs fn, then always releases. */
  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}
