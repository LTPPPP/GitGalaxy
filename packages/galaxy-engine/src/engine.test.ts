import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import type { Planet } from '@gitgalaxy/schema'
import {
  hexToOklab,
  layoutGalaxy,
  asteroidCount,
  galaxyRadius,
  orbitPositions,
  planetPace,
  orbitsOf,
  splitSun,
  SUN_RADIUS,
  moonCount,
  planetAura,
  planetGas,
  planetHeat,
  normalizeColor,
  OKABE_ITO,
  oklabToHex,
  pcg3d,
  planetColors,
  planetsExistingAt,
  planetRadius,
  R_MAX,
  rand01,
  raySphere,
  seedFromId,
} from './index'

const M = 0xffffffffn
function pcg3dRef(x: bigint, y: bigint, z: bigint) {
  const lcg = (v: bigint) => (v * 1664525n + 1013904223n) & M
  const mix = () => {
    x = (x + y * z) & M
    y = (y + z * x) & M
    z = (z + x * y) & M
  }
  ;[x, y, z] = [lcg(x), lcg(y), lcg(z)]
  mix()
  ;[x, y, z] = [x ^ (x >> 16n), y ^ (y >> 16n), z ^ (z >> 16n)]
  mix()
  return [Number(x), Number(y), Number(z)]
}

test('pcg3d matches golden vectors', () => {
  expect(pcg3d(0, 0, 0)).toEqual([2611992518, 2833812075, 1058359340])
  expect(pcg3d(1, 2, 3)).toEqual([4204755366, 1223881804, 1500469937])
})

test('pcg3d matches a BigInt reference', () => {
  let s = 1
  for (let i = 0; i < 20000; i++) {
    const [a, b, c] = pcg3d(s, i, s ^ i) // feed outputs back in for spread-out inputs
    expect(pcg3d(a, b, c)).toEqual(pcgRefOf(a, b, c))
    s = c
  }
  function pcgRefOf(a: number, b: number, c: number) {
    return pcg3dRef(BigInt(a), BigInt(b), BigInt(c))
  }
})

test('seedFromId keeps ids above 2^32 distinct', () => {
  expect(seedFromId(2 ** 32 + 7)).toEqual([7, 1])
  expect(rand01(seedFromId(7), 0)).not.toBe(rand01(seedFromId(2 ** 32 + 7), 0))
  const r = rand01(seedFromId(123), 1)
  expect(r).toBeGreaterThanOrEqual(0)
  expect(r).toBeLessThan(1)
})

const planet = (id: number, stars = 0): Planet => ({
  id,
  name: `r${id}`,
  stars,
  forks: 0,
  archived: false,
  fork: false,
  createdAt: new Date(Date.UTC(2015, 0, 1 + id)).toISOString(),
  pushedAt: null,
  language: null,
  languageColor: null,
  sizeKb: 0,
  openIssues: 0,
  hasHomepage: false,
})
const planets = (n: number) => Array.from({ length: n }, (_, i) => planet(i + 1))

test('layout is deterministic and independent of input order', () => {
  const a = layoutGalaxy(planets(300), 42)
  const b = layoutGalaxy(planets(300).reverse(), 42)
  expect(b.positions).toEqual(a.positions)
  expect(b.order.map((p) => p.id)).toEqual(a.order.map((p) => p.id))
})

test('no two planets overlap even at maximum radius', () => {
  const { positions } = layoutGalaxy(planets(2000), 42)
  let min = Infinity
  for (let i = 0; i < 2000; i++)
    for (let j = i + 1; j < 2000; j++)
      min = Math.min(
        min,
        Math.hypot(
          positions[3 * i]! - positions[3 * j]!,
          positions[3 * i + 1]! - positions[3 * j + 1]!,
          positions[3 * i + 2]! - positions[3 * j + 2]!,
        ),
      )
  expect(min).toBeGreaterThan(2 * R_MAX)
})

test('old planets do not move when a repo is added or stars change', () => {
  const before = layoutGalaxy(planets(100), 42).positions
  const grown = planets(101).map((p) => ({ ...p, stars: p.id * 1000 }))
  expect(layoutGalaxy(grown, 42).positions.slice(0, 300)).toEqual(before)
})

test('planetRadius is monotonic and clamped', () => {
  expect(planetRadius(0)).toBe(0.5)
  expect(planetRadius(128)).toBeGreaterThan(planetRadius(8))
  expect(planetRadius(1e9)).toBe(R_MAX)
})

test('engine stays free of rendering and network dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  expect(Object.keys(pkg.dependencies)).toEqual(['@gitgalaxy/schema'])
})

test('raySphere: hit, miss, behind, inside', () => {
  expect(raySphere(0, 0, 0, 0, 0, 1, 0, 0, 10, 2)).toBe(8)
  expect(raySphere(0, 0, 0, 0, 0, 1, 3, 0, 10, 2)).toBe(-1)
  expect(raySphere(0, 0, 0, 0, 0, 1, 0, 0, -10, 2)).toBe(-1)
  expect(raySphere(0, 0, 9, 0, 0, 1, 0, 0, 10, 2)).toBe(0)
})

test('moonCount is logarithmic and capped', () => {
  expect([0, 1, 3, 7, 255, 50_000].map(moonCount)).toEqual([0, 1, 2, 3, 8, 8])
})

test('Oklab conversion: white is L=1 neutral, and hex round-trips', () => {
  const [L, a, b] = hexToOklab('#ffffff')
  expect(L).toBeCloseTo(1, 4)
  expect(Math.hypot(a, b)).toBeLessThan(1e-4)
  for (const hex of ['#3178c6', '#f1e05a', '#dea584', '#000080', '#701516', '#8b949e'])
    expect(oklabToHex(hexToOklab(hex))).toBe(hex)
})

test('normalizeColor lifts dark colours, keeps hue, rejects junk', () => {
  const navy = hexToOklab('#000080')
  const lifted = hexToOklab(normalizeColor('#000080'))
  expect(lifted[0]).toBeGreaterThan(0.6)
  expect(Math.atan2(lifted[2], lifted[1])).toBeCloseTo(Math.atan2(navy[2], navy[1]), 1)
  expect(normalizeColor('#dea584')).toBe('#dea584') // already in band: unchanged
  expect(normalizeColor('red')).toBe('#8b949e')
})

test('planetColors: same language same colour; colour-blind mode uses Okabe-Ito for the top languages', () => {
  const lang = (id: number, language: string | null, languageColor: string | null = null) => ({
    ...planet(id),
    language,
    languageColor,
  })
  const ps = [lang(1, 'Rust', '#dea584'), lang(2, 'Rust', '#dea584'), lang(3, 'Zig'), lang(4, 'Zig'), lang(5, null)]
  const normal = planetColors(ps, 'language')
  expect(normal.get(1)).toBe(normal.get(2))
  expect(normal.get(3)).toBe(normal.get(4))
  expect(normal.get(3)).toMatch(/^#[0-9a-f]{6}$/)
  expect(normal.get(5)).toBe('#8b949e')
  const safe = planetColors(ps, 'colorblind')
  expect([safe.get(1), safe.get(3), safe.get(5)]).toEqual([OKABE_ITO[0], OKABE_ITO[1], '#8b949e'])
})

test('planetsExistingAt counts the prefix of repos created by a moment', () => {
  const { order } = layoutGalaxy(planets(10), 42)
  const at = (i: number) => Date.parse(order[i]!.createdAt)
  expect(planetsExistingAt(order, at(0) - 1)).toBe(0)
  expect(planetsExistingAt(order, at(0))).toBe(1)
  expect(planetsExistingAt(order, at(4) + 1)).toBe(5)
  expect(planetsExistingAt(order, at(9) + 1e9)).toBe(10)
})

// Property tests: many random galaxies from a fixed seed, so a failure is reproducible.
const random = (i: number, channel: number) => pcg3d(i, channel, 9001)[0] / 2 ** 32
const randomGalaxy = (run: number, n: number): Planet[] =>
  Array.from({ length: n }, (_, i) => ({
    ...planet(i + 1, Math.floor(10 ** (random(run * 1000 + i, 1) * 5.5))),
    id: 1 + Math.floor(random(run * 1000 + i, 2) * 2 ** 40) + i, // ids beyond 2^32, all distinct enough to sort
    createdAt: new Date(Date.UTC(2010, 0, 1) + Math.floor(random(run * 1000 + i, 3) * 5e11)).toISOString(),
  }))

test('property: adding a newer repo never moves an existing planet, and no two planets overlap', () => {
  for (let run = 0; run < 40; run++) {
    const galaxy = randomGalaxy(run, 5 + Math.floor(random(run, 4) * 400))
    const before = layoutGalaxy(galaxy, run)
    const newer = { ...planet(1, 123), id: 2 ** 41, createdAt: '2099-01-01T00:00:00.000Z' }
    const after = layoutGalaxy([newer, ...galaxy], run)
    expect(after.positions.slice(0, before.positions.length)).toEqual(before.positions)

    // Count in plain code and assert once: an expect() per pair is a million calls and times out in CI.
    const { order, positions: p } = before
    const radii = order.map((q) => planetRadius(q.stars))
    let overlaps = 0
    for (let i = 0; i < order.length; i++)
      for (let j = i + 1; j < order.length; j++)
        if (Math.hypot(p[3 * i]! - p[3 * j]!, p[3 * i + 2]! - p[3 * j + 2]!) <= radii[i]! + radii[j]!) overlaps++
    expect(overlaps).toBe(0)
  }
})

test('property: planetsExistingAt agrees with a plain filter at any moment', () => {
  for (let run = 0; run < 40; run++) {
    const { order } = layoutGalaxy(randomGalaxy(run, 200), run)
    const time = Date.UTC(2010, 0, 1) + random(run, 5) * 5e11
    expect(planetsExistingAt(order, time)).toBe(order.filter((q) => Date.parse(q.createdAt) <= time).length)
  }
})

test('property: a ray aimed at a sphere centre from outside hits at distance - radius', () => {
  for (let i = 0; i < 500; i++) {
    const [cx, cy, cz] = [1, 2, 3].map((c) => (random(i, c) - 0.5) * 200) as [number, number, number]
    const radius = 0.5 + random(i, 4) * 5
    const distance = Math.hypot(cx, cy, cz)
    if (distance <= radius) continue
    expect(raySphere(0, 0, 0, cx / distance, cy / distance, cz / distance, cx, cy, cz, radius)).toBeCloseTo(
      distance - radius,
      6,
    )
    expect(raySphere(0, 0, 0, -cx / distance, -cy / distance, -cz / distance, cx, cy, cz, radius)).toBe(-1)
  }
})

test('property: any colour normalizes to a valid hex that is bright enough for a dark sky', () => {
  for (let i = 0; i < 500; i++) {
    const hex = '#' + Math.floor(random(i, 6) * 0x1000000).toString(16).padStart(6, '0')
    const out = normalizeColor(hex)
    expect(out).toMatch(/^#[0-9a-f]{6}$/)
    expect(hexToOklab(out)[0]).toBeGreaterThan(0.55)
  }
})

test('planet traits: heat cools with time since the last push, aura and gas are log scales, asteroids are capped', () => {
  const now = Date.UTC(2026, 0, 1)
  expect(planetHeat(new Date(now).toISOString(), now)).toBe(1)
  expect(planetHeat(new Date(now - 180 * 86_400_000).toISOString(), now)).toBeCloseTo(Math.exp(-1), 6)
  expect(planetHeat(null, now)).toBe(0)
  expect(planetHeat('2099-01-01T00:00:00Z', now)).toBe(1) // clock skew never overheats
  expect([0, 99, 9_999, 10 ** 7].map(planetAura).map((v) => +v.toFixed(2))).toEqual([0, 0.5, 1, 1])
  expect([0, 999, 300_000, 10 ** 9].map(planetGas).map((v) => +v.toFixed(2))).toEqual([0, 0, 0.99, 1])
  expect([0, 1, 3, 255, 10_000].map(asteroidCount)).toEqual([0, 3, 6, 24, 24])
})

test('the centre is left clear for the sun and galaxyRadius bounds every planet', () => {
  for (const n of [1, 2, 53, 1000]) {
    const { order, positions: p } = layoutGalaxy(
      planets(n).map((q) => ({ ...q, stars: 10 ** 6 })),
      7,
    )
    for (let i = 0; i < order.length; i++) {
      const d = Math.hypot(p[3 * i]!, p[3 * i + 2]!)
      expect(d - R_MAX).toBeGreaterThan(SUN_RADIUS * 1.5) // even the largest planet stays well clear
      expect(d + R_MAX).toBeLessThanOrEqual(galaxyRadius(n) + 1e-9)
    }
  }
})

test('splitSun takes the profile repository out of the planets, case-insensitively', () => {
  const ps = [planet(1), { ...planet(2), name: 'Octo' }, planet(3)]
  const { sun, planets: rest } = splitSun(ps, 'octo')
  expect(sun?.id).toBe(2)
  expect(rest.map((p) => p.id)).toEqual([1, 3])
  expect(splitSun(ps, 'nobody')).toEqual({ sun: null, planets: ps })
})

test('orbits start at the layout, keep their distance from the sun, and faster-growing repositories go faster', () => {
  const now = Date.parse('2030-01-01T00:00:00Z')
  const base = planets(200)
  const layout = layoutGalaxy(
    base.map((p, i) => ({ ...p, sizeKb: i === 0 ? 0 : i === 1 ? 10 ** 7 : 500 })),
    7,
  )
  const orbits = orbitsOf(layout, now)
  const out = new Float32Array(layout.positions.length)
  orbitPositions(layout, orbits, 0, out)
  expect(Array.from(out)).toEqual(Array.from(layout.positions))
  // A quarter turn for the 500 kB planets: where a tilted orbit is furthest from the layout's plane.
  orbitPositions(layout, orbits, Math.PI / 2 / orbits.speed[5]!, out)
  const p = layout.positions
  let tilted = 0
  layout.order.forEach((planet, i) => {
    const r = Math.hypot(p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!)
    expect(Math.hypot(out[3 * i]!, out[3 * i + 1]!, out[3 * i + 2]!)).toBeCloseTo(r, 3)
    if (Math.abs(out[3 * i + 1]!) > 4) tilted++ // higher than the layout ever puts a planet
    if (planet.sizeKb === 0) expect(orbits.speed[i]).toBeCloseTo(0.015, 5) // no growth: slowest
    if (planet.sizeKb === 10 ** 7) expect(orbits.speed[i]).toBeCloseTo(0.16, 5) // capped: fastest
  })
  expect(tilted).toBeGreaterThan(100) // orbits lean every way, not all in one plane
  expect(planetPace(3650, '2020-01-01T00:00:00Z', Date.parse('2030-01-01T00:00:00Z'))).toBeCloseTo(Math.log10(2) / 2, 2)
})
