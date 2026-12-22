import { normalizeColor, NO_LANGUAGE_COLOR, pcg3d } from '@gitgalaxy/engine'
import type { RepoActivity } from '@gitgalaxy/schema'

const W = 480
const H = 210
const LEFT = 24
const RIGHT = W - 24
const TOP = 96
const BASE = 160 // y of the chart's baseline
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
// Names and languages come from GitHub: escape them before they go into markup.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const CARD_FONT = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`

/**
 * What both README cards share: night-sky background, twinkling stars, gradient border,
 * and the animations. GitHub shows README images as <img>, where CSS animations inside
 * an SVG run but scripts do not, so all motion is CSS. Every animation only has a
 * "from" state: where animations do not run (or reduced motion is asked for) the card
 * is simply its finished self. Class names are prefixed because the repository page
 * inlines the SVG into its HTML.
 */
export function cardFrame(w: number, h: number, seed: number): string {
  let stars = ''
  for (let i = 0; i < 46; i++) {
    const [a, b, c] = pcg3d(i, seed, 77)
    const size = 0.6 + (c % 100) / 90
    stars += `<rect class="gg-tw" x="${((a / 2 ** 32) * w).toFixed(1)}" y="${((b / 2 ** 32) * h).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="1" style="animation-delay:-${((c >>> 8) % 40) / 10}s"/>`
  }
  return `<defs>
<linearGradient id="gg-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset=".55" stop-color="#05060f"/><stop offset="1" stop-color="#150b2a"/></linearGradient>
<radialGradient id="gg-neb" cx=".78" cy=".45" r=".6"><stop offset="0" stop-color="#5b6cff" stop-opacity=".32"/><stop offset=".5" stop-color="#b14cff" stop-opacity=".1"/><stop offset="1" stop-color="#05060f" stop-opacity="0"/></radialGradient>
<linearGradient id="gg-edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ab4ff"/><stop offset=".5" stop-color="#2a2f45"/><stop offset="1" stop-color="#c58aff"/></linearGradient>
<linearGradient id="gg-ink" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a9c4ff"/></linearGradient>
<radialGradient id="gg-sun"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffb347" stop-opacity=".7"/><stop offset="1" stop-color="#ff7a18" stop-opacity="0"/></radialGradient>
<linearGradient id="gg-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ab4ff" stop-opacity=".75"/><stop offset="1" stop-color="#b14cff" stop-opacity=".08"/></linearGradient>
<clipPath id="gg-clip"><rect width="${w}" height="${h}" rx="12"/></clipPath>
</defs>
<style>
.gg .gg-tw{fill:#fff;animation:gg-tw 2.6s ease-in-out infinite alternate}
.gg .gg-in{animation:gg-in .9s ease-out both}
.gg .gg-spin{transform-origin:0 0;animation:gg-spin linear infinite}
.gg .gg-pulse{transform-origin:0 0;animation:gg-pulse 2.4s ease-in-out infinite alternate}
.gg .gg-grow{animation:gg-grow 1.4s cubic-bezier(.2,.8,.2,1) both}
.gg .gg-wide{animation:gg-wide 1.2s .5s ease-out both}
.gg .gg-drift{animation:gg-drift 14s ease-in-out infinite alternate}
@keyframes gg-tw{from{opacity:.12}}
@keyframes gg-in{from{opacity:0;transform:translateY(8px)}}
@keyframes gg-spin{to{transform:rotate(360deg)}}
@keyframes gg-pulse{from{opacity:.55;transform:scale(.8)}}
@keyframes gg-grow{from{transform:scaleY(0)}}
@keyframes gg-wide{from{transform:scaleX(0)}}
@keyframes gg-drift{from{transform:translate(-14px,6px)}}
@media (prefers-reduced-motion:reduce){.gg *{animation:none!important}}
</style>
<g clip-path="url(#gg-clip)"><rect width="${w}" height="${h}" fill="url(#gg-bg)"/><rect class="gg-drift" x="-20" y="-20" width="${w + 40}" height="${h + 40}" fill="url(#gg-neb)"/>${stars}</g>
<rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="12" fill="none" stroke="url(#gg-edge)" stroke-width="1.5"/>`
}

/**
 * A repository's life as one SVG: commits over time from creation to now, release
 * marks under the axis, totals above, languages along the bottom.
 */
export function repoCardSvg(a: RepoActivity): string {
  const start = Date.parse(a.createdAt)
  const span = Math.max(1, Date.parse(a.fetchedAt) - start)
  const peak = Math.max(1, ...a.buckets)
  const step = (RIGHT - LEFT) / a.buckets.length
  // Step chart: each slice is a flat run, which is what a count per slice actually is.
  let area = `M${LEFT} ${BASE}`
  a.buckets.forEach((n, i) => {
    const y = (BASE - (n / peak) * (BASE - TOP)).toFixed(1)
    area += `V${y}H${(LEFT + (i + 1) * step).toFixed(1)}`
  })
  area += `V${BASE}Z`

  const releases = a.releaseDates
    .map((d) => LEFT + ((Date.parse(d) - start) / span) * (RIGHT - LEFT))
    .filter((x) => x >= LEFT && x <= RIGHT)
    .map((x) => `<path d="M${x.toFixed(1)} ${BASE + 3}v6"/>`)
    .join('')

  let x = LEFT
  const total = a.languages.reduce((sum, l) => sum + l.share, 0) || 1
  const languages = a.languages
    .map((l) => {
      const width = (l.share / total) * (RIGHT - LEFT)
      const rect = `<rect x="${x.toFixed(1)}" y="${H - 15}" width="${width.toFixed(1)}" height="5" fill="${l.color ? normalizeColor(l.color) : NO_LANGUAGE_COLOR}"><title>${esc(l.name)} ${Math.round((l.share / total) * 100)}%</title></rect>`
      x += width
      return rect
    })
    .join('')

  const title = esc(`${a.owner}/${a.name}`)
  const stats = [
    `${compact.format(a.commits)} commits`,
    `${compact.format(a.stars)} stars`,
    `${compact.format(a.forks)} forks`,
    `${compact.format(a.pullRequests)} PRs`,
    `${compact.format(a.releases)} releases`,
  ].join('  ·  ')
  const year = (iso: string) => iso.slice(0, 4)

  // The last slice's level: where the "now" marker sits.
  const nowY = BASE - ((a.buckets.at(-1) ?? 0) / peak) * (BASE - TOP)
  let seed = 0
  for (const ch of title) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0

  return `<svg xmlns="http://www.w3.org/2000/svg" class="gg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Activity of ${title}: ${a.commits} commits since ${year(a.createdAt)}, ${a.stars} stars, ${a.releases} releases">
<title>Activity of ${title}</title>
${cardFrame(W, H, seed)}
<g ${CARD_FONT}>
<text class="gg-in" x="${LEFT}" y="30" font-size="11" letter-spacing="1.2" fill="#8ab4ff">GITGALAXY · REPOSITORY ACTIVITY${a.archived ? ' · ARCHIVED' : ''}</text>
<text class="gg-in" style="animation-delay:.1s" x="${LEFT}" y="56" font-size="19" font-weight="700" fill="url(#gg-ink)"${title.length > 34 ? ` textLength="${RIGHT - LEFT}" lengthAdjust="spacingAndGlyphs"` : ''}>${title}</text>
<text class="gg-in" style="animation-delay:.2s" x="${LEFT}" y="78" font-size="11.5" fill="#b3b9d1">${stats}</text>
<text x="${LEFT}" y="${BASE + 22}" font-size="10" fill="#7d84a3">${year(a.createdAt)}</text>
<text x="${RIGHT}" y="${BASE + 22}" font-size="10" fill="#7d84a3" text-anchor="end">${year(a.fetchedAt)}</text>
<text x="${W / 2}" y="${BASE + 22}" font-size="10" fill="#7d84a3" text-anchor="middle">commits over time · marks are releases</text>
</g>
<path class="gg-grow" style="transform-origin:0 ${BASE}px" d="${area}" fill="url(#gg-area)" stroke="#a9c4ff" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M${LEFT} ${BASE}H${RIGHT}" stroke="#3a4060"/>
<g transform="translate(${RIGHT} ${nowY.toFixed(1)})"><circle class="gg-pulse" r="7" fill="url(#gg-sun)"/><circle r="2" fill="#fff3c4"/></g>
<g class="gg-in" style="animation-delay:1s" stroke="#f0e442" stroke-width="1.2" stroke-linecap="round">${releases}</g>
<g class="gg-wide" style="transform-origin:${LEFT}px 0">${languages}</g>
</svg>`
}
