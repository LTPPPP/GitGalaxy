import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import type { Planet } from '@gitgalaxy/schema'
import { layoutGalaxy, pcg3d, planetRadius, R_MAX, rand01, raySphere, seedFromId } from './index'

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
