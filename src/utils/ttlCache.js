/**
 * Tiny in-memory cache with a time-to-live, used for per-request lookups that are expensive to repeat
 * (the signed-in user, a mentor's intern list). It lives in this one Node process, which is exactly
 * what a single Render instance is; with several instances use short TTLs or move it to Redis.
 *
 * A ttl of 0 (or less) turns the cache off: nothing is stored and every call hits the loader.
 */
export class TtlCache {
  #map = new Map();
  #ttlMs;
  #max;
  #now;

  constructor({ ttlMs, max = 500, now = Date.now }) {
    this.#ttlMs = ttlMs;
    this.#max = max;
    this.#now = now;
  }

  get enabled() {
    return this.#ttlMs > 0;
  }

  get size() {
    return this.#map.size;
  }

  get(key) {
    const entry = this.#map.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.#now()) {
      this.#map.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value) {
    if (!this.enabled) return value;
    if (!this.#map.has(key) && this.#map.size >= this.#max) {
      this.#map.delete(this.#map.keys().next().value); // drop the oldest entry
    }
    this.#map.set(key, { value, expiresAt: this.#now() + this.#ttlMs });
    return value;
  }

  delete(key) {
    this.#map.delete(key);
  }

  clear() {
    this.#map.clear();
  }

  /**
   * Returns the cached value or runs `loader` once, even when many callers ask at the same moment.
   * Failed loads are not kept, so the next call tries again.
   */
  wrap(key, loader) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const pending = Promise.resolve().then(loader);
    if (!this.enabled) return pending;
    this.set(key, pending);
    pending.catch(() => {
      if (this.#map.get(key)?.value === pending) this.#map.delete(key);
    });
    return pending;
  }
}
