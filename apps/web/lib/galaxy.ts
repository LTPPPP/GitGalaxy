import { after } from 'next/server'
import { fetchUserGalaxy, getOrRevalidate, GithubError } from '@gitgalaxy/github'
import { galaxySchema, SCHEMA_VERSION, type Galaxy } from '@gitgalaxy/schema'
import { demoGalaxy } from './demo-galaxy'
import { overRateLimit, TooManyRequestsError } from './rate-limit'
import { store } from './store'

const BLOCK_KEY = 'gh:blocked_until'
const HOUR = 3_600_000

const nullableGalaxy = galaxySchema.nullable()
const parse = (raw: unknown): Galaxy | null | undefined => nullableGalaxy.safeParse(raw).data

/** Runs only when Redis has nothing fresh, so this is the only path that can spend GitHub quota. */
async function loadGalaxy(login: string, ip: string): Promise<Galaxy | null> {
  const token = process.env.GITHUB_TOKEN
  if (!token) {
    if (process.env.NODE_ENV !== 'production') return demoGalaxy(login)
    throw new Error('GITHUB_TOKEN is not set')
  }
  if (await overRateLimit(ip)) throw new TooManyRequestsError('Too many requests')
  // GitHub told us when we may call again; until then every instance skips the call.
  if (await store.get(BLOCK_KEY)) throw new GithubError('rate_limited', 'GitHub quota exhausted')
  try {
    return await fetchUserGalaxy(login, { token })
  } catch (e) {
    if (e instanceof GithubError && e.kind === 'rate_limited' && e.retryAt)
      await store.set(BLOCK_KEY, '1', Math.max(1, Math.ceil((e.retryAt - Date.now()) / 1000)))
    throw e
  }
}

/** `login` must already be validated and lowercased. Shared by the API route and the page. */
export function getGalaxy(login: string, ip: string) {
  return getOrRevalidate(store, `gg:v${SCHEMA_VERSION}:galaxy:${login}`, () => loadGalaxy(login, ip), {
    softTtlMs: (galaxy) => (galaxy ? HOUR : HOUR / 6),
    hardTtlSec: 7 * 24 * 3600,
    parse,
    defer: after,
  })
}
