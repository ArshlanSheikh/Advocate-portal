/**
 * In-Memory Rate Limit Store
 *
 * Implements independent key-scoped fixed windows with lazy expiration on read/increment
 * and periodic background cleanup. Exposes an async increment contract so a Redis store
 * adapter can replace it later without modifying middleware or route integrations.
 */

export class InMemoryRateLimitStore {
  /**
   * @param {{ cleanupIntervalMs?: number }} [options]
   */
  constructor({ cleanupIntervalMs = 60 * 1000 } = {}) {
    this.store = new Map();
    this.cleanupIntervalMs = cleanupIntervalMs;
    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.cleanupIntervalMs);

    // Allow Node event loop to exit cleanly during CLI scripts and tests
    if (typeof this.cleanupTimer.unref === "function") {
      this.cleanupTimer.unref();
    }
  }

  /**
   * Increments the counter for `key` within `windowMs`, resetting expired entries lazily.
   *
   * @param {string} key
   * @param {number} windowMs
   * @param {number} [now]
   * @returns {Promise<{ count: number, resetAt: number, remainingMs: number }>}
   */
  async increment(key, windowMs, now = Date.now()) {
    const existing = this.store.get(key);

    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowMs;
      this.store.set(key, { count: 1, resetAt });
      return {
        count: 1,
        resetAt,
        remainingMs: windowMs,
      };
    }

    existing.count += 1;
    return {
      count: existing.count,
      resetAt: existing.resetAt,
      remainingMs: Math.max(0, existing.resetAt - now),
    };
  }

  /**
   * Inspects an entry if present and non-expired (lazy expiration on read).
   *
   * @param {string} key
   * @param {number} [now]
   * @returns {{ count: number, resetAt: number } | null}
   */
  get(key, now = Date.now()) {
    const existing = this.store.get(key);
    if (!existing) return null;
    if (existing.resetAt <= now) {
      this.store.delete(key);
      return null;
    }
    return existing;
  }

  /**
   * Removes all expired buckets from memory.
   *
   * @param {number} [now]
   * @returns {number} Number of removed entries
   */
  cleanup(now = Date.now()) {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (entry.resetAt <= now) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear() {
    this.store.clear();
  }

  destroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.store.clear();
  }
}

export const defaultRateLimitStore = new InMemoryRateLimitStore();
