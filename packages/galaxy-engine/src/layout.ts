import type { Planet } from '@gitgalaxy/schema'
import { planetPace, R_MAX } from './mapping'
import { Channel, rand01, seedFromId } from './seed'

const GOLDEN_ANGLE = 2.39996323
// Closest pair on a Vogel spiral is 1.546 * SPACING apart (measured, n <= 5000),
// so 7 keeps two R_MAX = 5 planets from touching.
export const SPACING = 7
// The innermost slots of the spiral stay empty: that is where the sun sits. Skipping
// slots (rather than shifting radii) keeps it the same spiral, so the spacing guarantee holds.
const SUN_SLOTS = 4
export const SUN_RADIUS = 4

/** Distance from the centre to the outer edge of a galaxy of `count` planets. */
export function galaxyRadius(count: number): number {
  return SPACING * Math.sqrt(count + SUN_SLOTS) + R_MAX
}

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
    const slot = n + SUN_SLOTS
    const r = SPACING * Math.sqrt(slot + 0.5)
    const theta = slot * GOLDEN_ANGLE + theta0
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

/**
 * The sun is the account itself: its profile README repository (the one named like the
 * account) when there is one. That repository is not laid out as a planet.
 */
export function splitSun(planets: readonly Planet[], login: string): { sun: Planet | null; planets: Planet[] } {
  const name = login.toLowerCase()
  const sun = planets.find((p) => p.name.toLowerCase() === name) ?? null
  return { sun, planets: planets.filter((p) => p !== sun) }
}

export interface Orbits {
  /** Per planet, the position a quarter turn ahead: position(angle) = p cos(angle) + v sin(angle). */
  v: Float32Array
  /** Radians per second. */
  speed: Float32Array
}

const MIN_SPEED = 0.015 // rad/s for a repository that barely grows: one turn in about 7 minutes
const MAX_SPEED = 0.16 // rad/s for the fastest-growing ones: one turn in about 40 seconds
const MAX_TILT = Math.PI / 2 // any lean up to vertical, either way: flat, diagonal and pole-over-pole orbits

/**
 * A circular orbit around the sun for every planet, starting from its layout position
 * (so at time 0 the galaxy is exactly the layout). Each orbit has its own tilt, and a
 * planet's speed follows how fast its repository has grown (see planetPace).
 * shortcut: planets on neighbouring orbits pass through each other in dense galaxies,
 * upgrade to spaced orbital shells if that becomes distracting.
 */
export function orbitsOf({ order, positions }: GalaxyLayout, now: number): Orbits {
  const v = new Float32Array(positions.length)
  const speed = new Float32Array(order.length)
  order.forEach((planet, i) => {
    const x = positions[3 * i]!
    const y = positions[3 * i + 1]!
    const z = positions[3 * i + 2]!
    const r = Math.hypot(x, y, z)
    const px = x / r
    const py = y / r
    const pz = z / r
    // Orbit normal: "up" made perpendicular to the planet's direction (so the circle is
    // centred on the sun), then turned around that direction by the orbit's tilt.
    const len = Math.sqrt(1 - py * py)
    const ax = (-py * px) / len
    const ay = (1 - py * py) / len
    const az = (-py * pz) / len
    const tilt = (rand01(seedFromId(planet.id), Channel.OrbitTilt) - 0.5) * 2 * MAX_TILT
    const c = Math.cos(tilt)
    const s = Math.sin(tilt)
    const nx = ax * c + (py * az - pz * ay) * s
    const ny = ay * c + (pz * ax - px * az) * s
    const nz = az * c + (px * ay - py * ax) * s
    v[3 * i] = ny * z - nz * y
    v[3 * i + 1] = nz * x - nx * z
    v[3 * i + 2] = nx * y - ny * x
    speed[i] = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * planetPace(planet.sizeKb, planet.createdAt, now)
  })
  return { v, speed }
}

/** Writes every planet's position at `seconds` into `out`. */
export function orbitPositions(layout: GalaxyLayout, orbits: Orbits, seconds: number, out: Float32Array): void {
  const p = layout.positions
  for (let i = 0; i < orbits.speed.length; i++) {
    const angle = orbits.speed[i]! * seconds
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    for (let k = 3 * i; k < 3 * i + 3; k++) out[k] = p[k]! * c + orbits.v[k]! * s
  }
}
