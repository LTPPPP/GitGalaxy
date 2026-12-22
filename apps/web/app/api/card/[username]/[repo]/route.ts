import { repoNameSchema, usernameSchema } from '@gitgalaxy/schema'
import { getRepoActivity } from '@/lib/galaxy'
import { clientIp } from '@/lib/rate-limit'
import { repoCardSvg } from '@/lib/repo-card'

// GitHub proxies README images and honours Cache-Control: refresh at most hourly, serve stale for a day.
const CACHE = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400'

/** README card for one public repository: `![](.../api/card/<owner>/<repo>)`. */
export async function GET(request: Request, { params }: { params: Promise<{ username: string; repo: string }> }) {
  const { username, repo } = await params
  const owner = usernameSchema.safeParse(username)
  const name = repoNameSchema.safeParse(repo)
  if (!owner.success || !name.success) return new Response('Invalid repository', { status: 400 })

  let activity
  try {
    activity = (await getRepoActivity(owner.data, name.data, clientIp(request.headers))).value
  } catch {
    return new Response('Unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!activity) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } })

  return new Response(repoCardSvg(activity), {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': CACHE,
      // An SVG opened directly is a document; make sure it can never run script.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
