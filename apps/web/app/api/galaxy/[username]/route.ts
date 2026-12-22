import { after } from 'next/server'
import { fetchUserGalaxy, getOrRevalidate, GithubError } from '@gitgalaxy/github'
import { galaxySchema, SCHEMA_VERSION, usernameSchema, type Galaxy } from '@gitgalaxy/schema'
import { CACHE_NOT_FOUND, CACHE_OK, NO_STORE } from '../../_lib/cache-headers'
import { overRateLimit } from '../../_lib/rate-limit'
import { store } from '../../_lib/store'

const ROUTE = '/api/galaxy/[username]'
const BLOCK_KEY = 'gh:blocked_until'
const HOUR = 3_600_000

const nullableGalaxy = galaxySchema.nullable()
const parse = (raw: unknown): Galaxy | null | undefined => nullableGalaxy.safeParse(raw).data

/** Runs only when Redis has nothing fresh, so this is the only path that can spend GitHub quota. */
async function loadGalaxy(request: Request, login: string): Promise<Galaxy | null> {
  const token = process.env.GITHUB_TOKEN
  if (!token) throw new Error('GITHUB_TOKEN is not set')
  await overRateLimit(request, ROUTE)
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

export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  const start = Date.now()
  const { username } = await params
  const respond = (status: number, body: unknown, cache: string, extra?: Record<string, string>) => {
    console.log(JSON.stringify({ route: ROUTE, status, durationMs: Date.now() - start, ...extra }))
    return Response.json(body, { status, headers: { 'Cache-Control': cache, ...extra } })
  }

  const parsed = usernameSchema.safeParse(username)
  if (!parsed.success) return respond(400, { error: 'invalid_username' }, CACHE_NOT_FOUND)
  const login = parsed.data
  // One cache entry per account, however the name was typed.
  if (login !== username) return Response.redirect(new URL(`/api/galaxy/${login}`, request.url), 308)

  try {
    const { value, stale } = await getOrRevalidate(
      store,
      `gg:v${SCHEMA_VERSION}:galaxy:${login}`,
      () => loadGalaxy(request, login),
      {
        softTtlMs: (galaxy) => (galaxy ? HOUR : HOUR / 6),
        hardTtlSec: 7 * 24 * 3600,
        parse,
        defer: after,
      },
    )
    if (!value) return respond(404, { error: 'not_found' }, CACHE_NOT_FOUND)
    return respond(200, value, CACHE_OK, stale ? { 'X-GitGalaxy-Stale': '1' } : undefined)
  } catch (e) {
    // Never cache a failure: the next request should get a fresh attempt.
    const reason = e instanceof GithubError ? e.kind : 'internal'
    console.error(JSON.stringify({ route: ROUTE, error: reason, message: e instanceof Error ? e.message : String(e) }))
    return respond(503, { error: 'unavailable', reason }, NO_STORE)
  }
}
