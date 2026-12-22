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

/**
 * Log-only for now: reports which requests would be blocked so the threshold can be
 * checked against real traffic before it is enforced. Returns true when over the limit.
 */
export async function overRateLimit(request: Request, route: string): Promise<boolean> {
  if (!limiter) return false
  // On Vercel the platform sets x-forwarded-for, so the first entry is the client.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  try {
    const { success } = await limiter.limit(ip)
    if (!success) console.log(JSON.stringify({ event: 'rate_limit_would_block', route }))
    return !success
  } catch {
    return false
  }
}
