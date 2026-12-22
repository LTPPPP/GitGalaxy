import { after } from 'next/server'
import { fetchRepoActivity, fetchUserGalaxy, getOrRevalidate, GithubError } from '@gitgalaxy/github'
import { galaxySchema, repoActivitySchema, SCHEMA_VERSION, type Galaxy, type RepoActivity } from '@gitgalaxy/schema'
import { demoGalaxy, demoRepoActivity } from './demo-galaxy'
import { overRateLimit, TooManyRequestsError } from './rate-limit'
import { store } from './store'

const BLOCK_KEY = 'gh:blocked_until'
const HOUR = 3_600_000

const nullableGalaxy = galaxySchema.nullable()
const parse = (raw: unknown): Galaxy | null | undefined => nullableGalaxy.safeParse(raw).data

/**
 * Runs only when Redis has nothing fresh, so this is the only path that can spend GitHub quota.
 * Without a token, development gets made-up data and production fails loudly.
 */
async function viaGithub<T>(ip: string, demo: () => T, call: (token: string) => Promise<T>): Promise<T> {
  const token = process.env.GITHUB_TOKEN
  if (!token) {
    if (process.env.NODE_ENV !== 'production') return demo()
    throw new Error('GITHUB_TOKEN is not set')
  }
  if (await overRateLimit(ip)) throw new TooManyRequestsError('Too many requests')
  // GitHub told us when we may call again; until then every instance skips the call.
  if (await store.get(BLOCK_KEY)) throw new GithubError('rate_limited', 'GitHub quota exhausted')
  try {
    return await call(token)
  } catch (e) {
    if (e instanceof GithubError && e.kind === 'rate_limited' && e.retryAt)
      await store.set(BLOCK_KEY, '1', Math.max(1, Math.ceil((e.retryAt - Date.now()) / 1000)))
    throw e
  }
}

const loadGalaxy = (login: string, ip: string) =>
  viaGithub<Galaxy | null>(ip, () => demoGalaxy(login), (token) => fetchUserGalaxy(login, { token }))

/** `login` must already be validated and lowercased. Shared by the API route and the page. */
export function getGalaxy(login: string, ip: string) {
  return getOrRevalidate(store, `gg:v${SCHEMA_VERSION}:galaxy:${login}`, () => loadGalaxy(login, ip), {
    softTtlMs: (galaxy) => (galaxy ? HOUR : HOUR / 6),
    hardTtlSec: 7 * 24 * 3600,
    parse,
    defer: after,
  })
}

const nullableActivity = repoActivitySchema.nullable()

/** `owner` and `name` must already be validated and lowercased. */
export function getRepoActivity(owner: string, name: string, ip: string) {
  return getOrRevalidate(
    store,
    `gg:v${SCHEMA_VERSION}:repo:${owner}/${name}`,
    () =>
      viaGithub<RepoActivity | null>(ip, () => demoRepoActivity(owner, name), (token) =>
        fetchRepoActivity(owner, name, { token }),
      ),
    {
      softTtlMs: (activity) => (activity ? HOUR : HOUR / 6),
      hardTtlSec: 7 * 24 * 3600,
      parse: (raw: unknown): RepoActivity | null | undefined => nullableActivity.safeParse(raw).data,
      defer: after,
    },
  )
}
