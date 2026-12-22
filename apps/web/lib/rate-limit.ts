import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { hasRedis } from './store'

// Declared at module scope so the in-memory block cache survives while the function is warm.
const limiter = hasRedis
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(30, '60 s'),
      prefix: 'gg:rl',
      timeout: 1000, // fail open if Redis is slow
    })
  : null

/** On Vercel the platform sets x-forwarded-for, so the first entry is the client. */
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

export class TooManyRequestsError extends Error {}

/**
 * True when this client is over the limit. Called only on a cache miss, so cached
 * galaxies stay available to everyone; the limit protects the GitHub quota.
 * Fails open: without Redis, or if Redis errors, nobody is blocked.
 */
export async function overRateLimit(ip: string): Promise<boolean> {
  if (!limiter) return false
  try {
    const { success } = await limiter.limit(ip)
    if (!success) console.log(JSON.stringify({ event: 'rate_limit_blocked' }))
    return !success
  } catch {
    return false
  }
}
