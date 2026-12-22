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
