export const R_MIN = 0.5
export const R_MAX = 5
const K = 0.9 // 100k stars reaches R_MAX

/** Log scale so 100k stars is 10x, not 100,000x, the size of 0 stars. */
export function planetRadius(stars: number): number {
  return Math.min(R_MAX, R_MIN + K * Math.log10(1 + Math.max(0, stars)))
}

export const MAX_MOONS = 8

/** Forks become moons, on a log scale: 1 fork = 1 moon, 255+ forks = 8. A 50k-fork repo must not spawn 50k moons. */
export function moonCount(forks: number): number {
  return Math.min(MAX_MOONS, Math.round(Math.log2(1 + Math.max(0, forks))))
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const DAY = 86_400_000

/** Temperature: 1 = pushed just now, cooling with a half-life of about four months; 0 = never pushed. */
export function planetHeat(pushedAt: string | null, now: number): number {
  return pushedAt ? clamp01(Math.exp(-Math.max(0, now - Date.parse(pushedAt)) / (180 * DAY))) : 0
}

/** Aura: how far a planet glows, from its stars. 0 stars = none, 10k stars = full. */
export function planetAura(stars: number): number {
  return clamp01(Math.log10(1 + Math.max(0, stars)) / 4)
}

/** Gas: 0 = small rocky repository (under 1 MB), 1 = gas giant (300 MB and up). */
export function planetGas(sizeKb: number): number {
  return clamp01((Math.log10(1 + Math.max(0, sizeKb)) - 3) / 2.5)
}

export const MAX_ASTEROIDS = 24

/** Open issues orbit as debris: 1 issue = 3 asteroids, 255+ issues = 24. */
export function asteroidCount(openIssues: number): number {
  return Math.min(MAX_ASTEROIDS, Math.round(3 * Math.log2(1 + Math.max(0, openIssues))))
}

/**
 * How fast a repository has grown, 0..1: kilobytes added per day of its life, on a log
 * scale (100 kB a day or more = 1). The galaxy query has no commit counts, so size per
 * day is the measure. Drives how fast the planet travels along its orbit.
 */
export function planetPace(sizeKb: number, createdAt: string, now: number): number {
  const days = Math.max(1, (now - Date.parse(createdAt)) / 86_400_000)
  return clamp01(Math.log10(1 + sizeKb / days) / 2)
}
