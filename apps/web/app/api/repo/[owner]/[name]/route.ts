import { repoNameSchema, usernameSchema } from '@gitgalaxy/schema'
import { CACHE_NOT_FOUND, CACHE_OK, NO_STORE } from '@/lib/cache-headers'
import { getRepoActivity } from '@/lib/galaxy'
import { clientIp, TooManyRequestsError } from '@/lib/rate-limit'

/** Everything known about one public repository, as JSON. Feeds the panel in the galaxy. */
export async function GET(request: Request, { params }: { params: Promise<{ owner: string; name: string }> }) {
  const raw = await params
  const owner = usernameSchema.safeParse(raw.owner)
  const name = repoNameSchema.safeParse(raw.name)
  if (!owner.success || !name.success)
    return Response.json({ error: 'invalid_repository' }, { status: 400, headers: { 'Cache-Control': CACHE_NOT_FOUND } })
  try {
    const { value } = await getRepoActivity(owner.data, name.data, clientIp(request.headers))
    if (!value) return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': CACHE_NOT_FOUND } })
    return Response.json(value, { headers: { 'Cache-Control': CACHE_OK } })
  } catch (e) {
    const limited = e instanceof TooManyRequestsError
    return Response.json(
      { error: limited ? 'too_many_requests' : 'unavailable' },
      { status: limited ? 429 : 503, headers: { 'Cache-Control': NO_STORE } },
    )
  }
}
