import { GithubError } from '@gitgalaxy/github'
import { usernameSchema } from '@gitgalaxy/schema'
import { CACHE_NOT_FOUND, CACHE_OK, NO_STORE } from '../../../../lib/cache-headers'
import { getGalaxy } from '../../../../lib/galaxy'
import { clientIp, TooManyRequestsError } from '../../../../lib/rate-limit'

const ROUTE = '/api/galaxy/[username]'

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
    const { value, stale } = await getGalaxy(login, clientIp(request.headers))
    if (!value) return respond(404, { error: 'not_found' }, CACHE_NOT_FOUND)
    return respond(200, value, CACHE_OK, stale ? { 'X-GitGalaxy-Stale': '1' } : undefined)
  } catch (e) {
    if (e instanceof TooManyRequestsError)
      return respond(429, { error: 'too_many_requests' }, NO_STORE, { 'Retry-After': '60' })
    // Never cache a failure: the next request should get a fresh attempt.
    const reason = e instanceof GithubError ? e.kind : 'internal'
    console.error(JSON.stringify({ route: ROUTE, error: reason, message: e instanceof Error ? e.message : String(e) }))
    return respond(503, { error: 'unavailable', reason }, NO_STORE)
  }
}
