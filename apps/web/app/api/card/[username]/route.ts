import { galaxyRadius, layoutGalaxy, planetColors, planetRadius, R_MAX, splitSun, SUN_RADIUS } from '@gitgalaxy/engine'
import { usernameSchema } from '@gitgalaxy/schema'
import { getGalaxy } from '@/lib/galaxy'
import { clientIp } from '@/lib/rate-limit'
import { CARD_FONT, cardFrame } from '@/lib/repo-card'

const W = 480
const H = 200
const MAP = 250 // width of the galaxy disc; it is drawn tilted, so about half as tall
const TILT = 0.5
const BANDS = 5 // rings of planets that turn at their own speed, inner ones fastest
// GitHub proxies README images and honours Cache-Control: refresh at most hourly, serve stale for a day.
const CACHE = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400'
const number = new Intl.NumberFormat('en')

/**
 * README card: an animated SVG of the galaxy, tilted and slowly turning around its sun.
 * GitHub READMEs render images only (no scripts, no iframes), so this is the embeddable
 * form of a galaxy; the motion is CSS inside the SVG (see cardFrame).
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
  const bands = Array.from({ length: BANDS }, () => '')
  order.forEach((planet, i) => {
    const x = positions[3 * i]!
    const z = positions[3 * i + 2]!
    // At this size small planets would be sub-pixel; keep every repo visible.
    const r = Math.max(0.8, planetRadius(planet.stars) * scale).toFixed(1)
    const band = Math.min(BANDS - 1, Math.floor((Math.hypot(x, z) / extent) * BANDS))
    bands[band] += `<circle cx="${(x * scale).toFixed(1)}" cy="${(z * scale).toFixed(1)}" r="${r}" fill="${colors.get(planet.id)}"${planet.archived ? ' opacity=".35"' : ''}/>`
  })
  const rings = bands
    .map((circles, b) => {
      const guide = (((b + 1) / BANDS) * MAP) / 2
      return `<ellipse rx="${guide.toFixed(1)}" ry="${guide.toFixed(1)}" fill="none" stroke="#8ab4ff" stroke-opacity=".13" stroke-width=".8"/><g class="gg-spin" style="animation-duration:${36 + b * 34}s">${circles}</g>`
    })
    .join('')

  // Top three languages, with the colour their planets have.
  const counts = new Map<string, { n: number; color: string }>()
  for (const p of galaxy.planets) {
    if (!p.language) continue
    const entry = counts.get(p.language) ?? { n: 0, color: colors.get(p.id)! }
    entry.n++
    counts.set(p.language, entry)
  }
  let lx = 24
  const languages = [...counts]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 3)
    .map(([name, { color }]) => {
      const label = name.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`) // names come from GitHub
      const item = `<circle cx="${lx + 4}" cy="162" r="4" fill="${color}"/><text x="${lx + 13}" y="166" font-size="11" fill="#b3b9d1">${label}</text>`
      lx += 13 + name.length * 6.2 + 12
      return item
    })
    .join('')

  const login = galaxy.owner.login
  const sun = Math.max(3, SUN_RADIUS * scale)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="gg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitGalaxy of ${login}: ${galaxy.totalRepos} repositories, ${stars} stars">
<title>GitGalaxy of ${login}</title>
${cardFrame(W, H, galaxy.owner.id)}
<g clip-path="url(#gg-clip)"><g transform="translate(${W - MAP / 2 + 18} ${H / 2}) scale(1 ${TILT}) rotate(-14)">${rings}<circle class="gg-pulse" r="${(sun * 4.5).toFixed(1)}" fill="url(#gg-sun)"/><circle r="${sun.toFixed(1)}" fill="#ffcf70"/></g></g>
<g ${CARD_FONT}>
<text class="gg-in" x="24" y="52" font-size="11" letter-spacing="1.6" fill="#8ab4ff">GITGALAXY</text>
<text class="gg-in" style="animation-delay:.12s" x="24" y="92" font-size="30" font-weight="800" fill="url(#gg-ink)"${login.length > 13 ? ' textLength="210" lengthAdjust="spacingAndGlyphs"' : ''}>${login}</text>
<text class="gg-in" style="animation-delay:.24s" x="24" y="120" font-size="13" fill="#b3b9d1"><tspan font-weight="700" fill="#e6e8f2">${number.format(galaxy.totalRepos)}</tspan> repositories  ·  <tspan font-weight="700" fill="#e6e8f2">${number.format(stars)}</tspan> stars</text>
<g class="gg-in" style="animation-delay:.36s">${languages}</g>
</g>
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
