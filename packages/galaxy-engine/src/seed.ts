// pcg3d from Jarzynski & Olano, "Hash Functions for GPU Rendering" (JCGT 2020).
// Integer-only so the GLSL twin (uvec3, WebGL2) gives the same bits on every GPU.

export type Seed = readonly [lo: number, hi: number]

export function pcg3d(x: number, y: number, z: number): [number, number, number] {
  x = (Math.imul(x, 1664525) + 1013904223) >>> 0
  y = (Math.imul(y, 1664525) + 1013904223) >>> 0
  z = (Math.imul(z, 1664525) + 1013904223) >>> 0
  x = (x + Math.imul(y, z)) >>> 0
  y = (y + Math.imul(z, x)) >>> 0
  z = (z + Math.imul(x, y)) >>> 0
  x = (x ^ (x >>> 16)) >>> 0
  y = (y ^ (y >>> 16)) >>> 0
  z = (z ^ (z >>> 16)) >>> 0
  x = (x + Math.imul(y, z)) >>> 0
  y = (y + Math.imul(z, x)) >>> 0
  z = (z + Math.imul(x, y)) >>> 0
  return [x, y, z]
}

/** GitHub database IDs can exceed 2^32, so keep both halves. */
export function seedFromId(id: number): Seed {
  return [id >>> 0, Math.floor(id / 2 ** 32) >>> 0]
}

/** Never renumber a released channel: it changes every shared galaxy. Bump GENERATOR_VERSION instead. */
export const Channel = {
  GalaxyAngle: 0,
  PlanetHeight: 1,
  NoiseX: 2,
  NoiseY: 3,
  NoiseZ: 4,
  Star: 5,
  Moon: 6,
  Asteroid: 7,
  RingTilt: 8,
  OrbitTilt: 9,
} as const

/** Uniform in [0, 1) from the top 24 bits, which float32 represents exactly. */
export function rand01(seed: Seed, channel: number): number {
  return (pcg3d(seed[0], seed[1], channel)[0] >>> 8) / 16777216
}
