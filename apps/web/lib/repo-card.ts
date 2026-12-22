import { normalizeColor, NO_LANGUAGE_COLOR } from '@gitgalaxy/engine'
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
      const rect = `<rect x="${x.toFixed(1)}" y="${H - 14}" width="${width.toFixed(1)}" height="4" fill="${l.color ? normalizeColor(l.color) : NO_LANGUAGE_COLOR}"><title>${esc(l.name)} ${Math.round((l.share / total) * 100)}%</title></rect>`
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

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Activity of ${title}: ${a.commits} commits since ${year(a.createdAt)}, ${a.stars} stars, ${a.releases} releases">
<title>Activity of ${title}</title>
<rect width="${W}" height="${H}" rx="12" fill="#05060f"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="none" stroke="#2a2f45"/>
<g font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<text x="${LEFT}" y="30" font-size="11" fill="#8ab4ff">GitGalaxy · repository activity${a.archived ? ' · archived' : ''}</text>
<text x="${LEFT}" y="56" font-size="19" font-weight="700" fill="#e6e8f2"${title.length > 34 ? ` textLength="${RIGHT - LEFT}" lengthAdjust="spacingAndGlyphs"` : ''}>${title}</text>
<text x="${LEFT}" y="78" font-size="11.5" fill="#9aa0b8">${stats}</text>
<text x="${LEFT}" y="${BASE + 22}" font-size="10" fill="#6b7290">${year(a.createdAt)}</text>
<text x="${RIGHT}" y="${BASE + 22}" font-size="10" fill="#6b7290" text-anchor="end">${year(a.fetchedAt)}</text>
<text x="${W / 2}" y="${BASE + 22}" font-size="10" fill="#6b7290" text-anchor="middle">commits over time · marks are releases</text>
</g>
<path d="${area}" fill="#8ab4ff" fill-opacity=".28" stroke="#8ab4ff" stroke-width="1"/>
<path d="M${LEFT} ${BASE}H${RIGHT}" stroke="#2a2f45"/>
<g stroke="#f0e442" stroke-width="1">${releases}</g>
${languages}
</svg>`
}
