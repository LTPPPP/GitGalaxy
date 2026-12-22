/**
 * Distance along a normalized ray to the nearest point on a sphere, or -1 if it misses.
 * A ray that starts inside the sphere hits at 0. Used for picking: one test per planet
 * instead of raycasting every triangle of every instance.
 */
export function raySphere(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  cx: number, cy: number, cz: number,
  radius: number,
): number {
  const lx = cx - ox
  const ly = cy - oy
  const lz = cz - oz
  const along = lx * dx + ly * dy + lz * dz
  const offAxis2 = lx * lx + ly * ly + lz * lz - along * along
  const r2 = radius * radius
  if (offAxis2 > r2) return -1
  const half = Math.sqrt(r2 - offAxis2)
  if (along + half < 0) return -1 // sphere entirely behind the ray
  return Math.max(0, along - half)
}
