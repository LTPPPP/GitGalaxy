/** Storage is injected so the SDK is not tied to Upstash (CLI, Action and tests pass their own). */
export interface CacheStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlSec: number): Promise<void>
}

interface Entry {
  v: unknown
  /** How long the last load took, ms. */
  delta: number
  softExpiry: number
}

/**
 * XFetch (Vattani et al., PVLDB 2015): refresh early with a probability that rises as
 * expiry approaches, so concurrent readers do not all recompute at the same instant.
 */
export function shouldRefreshEarly(
  now: number,
  softExpiry: number,
  delta: number,
  beta: number,
  rand: () => number,
): boolean {
  return now - delta * beta * Math.log(rand()) >= softExpiry
}

export interface RevalidateOptions<T> {
  /** After this the value is refreshed in the background but still served. */
  softTtlMs: number | ((value: T) => number)
  /** After this the value is gone; bounds how stale a fallback can be. */
  hardTtlSec: number
  /** Returns the value if it is still a valid T, else undefined (treated as a miss). */
  parse: (raw: unknown) => T | undefined
  beta?: number
  now?: () => number
  rand?: () => number
  /** Runs the background refresh; pass next/server `after` on serverless so it is not cut off. */
  defer?: (task: () => Promise<void>) => void
}

export async function getOrRevalidate<T>(
  store: CacheStore,
  key: string,
  loader: () => Promise<T>,
  opts: RevalidateOptions<T>,
): Promise<{ value: T; stale: boolean }> {
  const { beta = 1, now = Date.now, rand = Math.random, defer = (task) => void task() } = opts

  const load = async () => {
    const start = now()
    const value = await loader()
    const end = now()
    const soft = typeof opts.softTtlMs === 'function' ? opts.softTtlMs(value) : opts.softTtlMs
    const entry: Entry = { v: value, delta: end - start, softExpiry: end + soft }
    await store.set(key, JSON.stringify(entry), opts.hardTtlSec)
    return value
  }

  let entry: Entry | undefined
  let value: T | undefined
  try {
    const raw = await store.get(key)
    if (raw) {
      entry = JSON.parse(raw) as Entry
      value = opts.parse(entry.v)
    }
  } catch {
    // unreadable entry or cache outage: fall through to a fresh load
  }
  if (!entry || value === undefined) return { value: await load(), stale: false }

  if (shouldRefreshEarly(now(), entry.softExpiry, entry.delta, beta, rand)) {
    // Serve what we have now; if the refresh fails the old value stays until hardTtl.
    defer(() => load().then(() => {}, () => {}))
  }
  return { value, stale: now() >= entry.softExpiry }
}
