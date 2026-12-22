import { galaxyRadius, layoutGalaxy, planetColors, planetRadius, R_MAX, splitSun, SUN_RADIUS } from '@gitgalaxy/engine'
import { usernameSchema } from '@gitgalaxy/schema'
import { getGalaxy } from '@/lib/galaxy'
import { clientIp } from '@/lib/rate-limit'

const W = 480
const H = 200
const MAP = 168 // side of the square the galaxy is drawn in
// GitHub proxies README images and honours Cache-Control: refresh at most hourly, serve stale for a day.
const CACHE = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400'
const number = new Intl.NumberFormat('en')

/**
 * README card: an SVG image of the galaxy seen from above. GitHub READMEs render images
 * only (no scripts, no iframes), so this is the embeddable form of a galaxy.
 * Everything interpolated is a number or the validated login, so no escaping is needed.
 */
export async function GET(request: Request, { params }: { params: Promise<{ username: string }> }) {
  const parsed = usernameSchema.safeParse((await params).username)
  if (!parsed.success) return new Response('Invalid username', { status: 400 })

  let galaxy
  try {
    galaxy = (await getGalaxy(parsed.data, clientIp(request.headers))).value
  } catch {
    return new Response('Unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!galaxy) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } })

  const { order, positions } = layoutGalaxy(splitSun(galaxy.planets, galaxy.owner.login).planets, galaxy.owner.id)
  const colors = planetColors(galaxy.planets, 'language')
  const extent = galaxyRadius(order.length) + R_MAX
  const scale = MAP / (2 * extent)
  const stars = galaxy.planets.reduce((sum, p) => sum + p.stars, 0)
  const circles = order
    .map((planet, i) => {
      const cx = (positions[3 * i]! * scale).toFixed(1)
      const cy = (positions[3 * i + 2]! * scale).toFixed(1)
      // At this size small planets would be sub-pixel; keep every repo visible.
      const r = Math.max(0.6, planetRadius(planet.stars) * scale).toFixed(1)
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colors.get(planet.id)}"${planet.archived ? ' opacity=".35"' : ''}/>`
    })
    .join('')

  const login = galaxy.owner.login
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitGalaxy of ${login}: ${galaxy.totalRepos} repositories, ${stars} stars">
<title>GitGalaxy of ${login}</title>
<rect width="${W}" height="${H}" rx="12" fill="#05060f"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="none" stroke="#2a2f45"/>
<g font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<text x="24" y="60" font-size="13" fill="#8ab4ff">GitGalaxy</text>
<text x="24" y="96" font-size="26" font-weight="700" fill="#e6e8f2" textLength="${Math.min(230, login.length * 15)}" lengthAdjust="spacingAndGlyphs">${login}</text>
<text x="24" y="124" font-size="13" fill="#9aa0b8">${number.format(galaxy.totalRepos)} repositories</text>
<text x="24" y="144" font-size="13" fill="#9aa0b8">${number.format(stars)} stars</text>
</g>
<g transform="translate(${W - MAP / 2 - 16} ${H / 2})"><circle r="${Math.max(1.5, SUN_RADIUS * scale).toFixed(1)}" fill="#ffcf70"/>${circles}</g>
</svg>`
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': CACHE,
      // An SVG opened directly is a document; make sure it can never run script.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
