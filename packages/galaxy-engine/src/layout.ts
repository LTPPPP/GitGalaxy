import type { Planet } from '@gitgalaxy/schema'
import { Channel, rand01, seedFromId } from './seed'

const GOLDEN_ANGLE = 2.39996323
// Closest pair on a Vogel spiral is 1.546 * SPACING apart (measured, n <= 5000),
// so 7 keeps two R_MAX = 5 planets from touching.
export const SPACING = 7

export interface GalaxyLayout {
  /** Planets oldest first; index n owns positions[3n..3n+2]. */
  order: Planet[]
  positions: Float32Array
}

/**
 * Append-only Vogel spiral. A planet's slot depends only on how many repos are older
 * than it, never on stars, so planets stay put as stars change and as time is scrubbed.
 */
export function layoutGalaxy(planets: readonly Planet[], ownerId: number): GalaxyLayout {
  const order = [...planets].sort(
    (a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id - b.id),
  )
  const theta0 = rand01(seedFromId(ownerId), Channel.GalaxyAngle) * 2 * Math.PI
  const positions = new Float32Array(order.length * 3)
  order.forEach((planet, n) => {
    const r = SPACING * Math.sqrt(n + 0.5)
    const theta = n * GOLDEN_ANGLE + theta0
    positions[3 * n] = r * Math.cos(theta)
    positions[3 * n + 1] = (rand01(seedFromId(planet.id), Channel.PlanetHeight) - 0.5) * SPACING
    positions[3 * n + 2] = r * Math.sin(theta)
  })
  return { order, positions }
}

/**
 * How many planets of a layout's `order` existed at `time` (epoch ms). Because the order
 * is oldest first, the galaxy at any past moment is simply a prefix of it.
 */
export function planetsExistingAt(order: readonly Planet[], time: number): number {
  let lo = 0
  let hi = order.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (Date.parse(order[mid]!.createdAt) <= time) lo = mid + 1
    else hi = mid
  }
  return lo
}
