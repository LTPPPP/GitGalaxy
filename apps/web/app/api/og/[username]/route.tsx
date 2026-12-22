import { ImageResponse } from 'next/og'
import { galaxyRadius, layoutGalaxy, planetColors, planetRadius, R_MAX, splitSun, SUN_RADIUS } from '@gitgalaxy/engine'
import { usernameSchema } from '@gitgalaxy/schema'
import { getGalaxy } from '@/lib/galaxy'
import { clientIp } from '@/lib/rate-limit'

const SIZE = 560
// Rendering costs CPU on every miss, so let the CDN keep images for a day and serve stale for a week.
const CACHE = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800'
const number = new Intl.NumberFormat('en')

/** Share preview: the galaxy from above, drawn from the same layout as the 3D scene. */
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
  const stars = galaxy.planets.reduce((sum, p) => sum + p.stars, 0)

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 70px',
          background: '#05060f',
          color: '#e6e8f2',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 460 }}>
          <div style={{ fontSize: 28, color: '#8ab4ff' }}>GitGalaxy</div>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.1, marginTop: 12 }}>{galaxy.owner.login}</div>
          <div style={{ fontSize: 30, color: '#9aa0b8', marginTop: 20 }}>
            {`${number.format(galaxy.totalRepos)} repositories · ${number.format(stars)} stars`}
          </div>
        </div>
        <svg width={SIZE} height={SIZE} viewBox={`${-extent} ${-extent} ${2 * extent} ${2 * extent}`}>
          <circle cx={0} cy={0} r={SUN_RADIUS} fill="#ffcf70" />
          {order.map((planet, i) => (
            <circle
              key={planet.id}
              cx={positions[3 * i]}
              cy={positions[3 * i + 2]}
              r={planetRadius(planet.stars)}
              fill={colors.get(planet.id)}
              opacity={planet.archived ? 0.35 : 1}
            />
          ))}
        </svg>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'Cache-Control': CACHE } },
  )
}
