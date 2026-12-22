// The CDN is the primary cache: a HIT never runs the function. TTLs are starting points to tune.
export const CACHE_OK =
  'public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800'
// Short negative cache: absorbs scans of made-up names without hiding a newly created account for long.
export const CACHE_NOT_FOUND = 'public, max-age=0, s-maxage=300'
export const NO_STORE = 'no-store'
