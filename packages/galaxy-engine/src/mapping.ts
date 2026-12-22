export const R_MIN = 0.5
export const R_MAX = 5
const K = 0.9 // 100k stars reaches R_MAX

/** Log scale so 100k stars is 10x, not 100,000x, the size of 0 stars. */
export function planetRadius(stars: number): number {
  return Math.min(R_MAX, R_MIN + K * Math.log10(1 + Math.max(0, stars)))
}
