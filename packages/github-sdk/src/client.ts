export class GithubError extends Error {
  constructor(
    readonly kind: 'rate_limited' | 'upstream',
    message: string,
    /** Epoch ms before which GitHub must not be called again (rate_limited only). */
    readonly retryAt?: number,
  ) {
    super(message)
  }
}

export interface GithubClientOptions {
  /** Passed in, never read from env here, so the SDK works in a CLI or Action too. */
  token: string
  fetch?: typeof fetch
  timeoutMs?: number
  maxRetries?: number
  sleep?: (ms: number) => Promise<void>
  rand?: () => number
  now?: () => number
}

export interface GraphqlBody {
  data?: unknown
  errors?: { type?: string; message: string }[]
}

/** Full jitter: random in [0, min(cap, base * 2^attempt)). */
export function backoffDelay(attempt: number, rand: () => number, base = 250, cap = 2000): number {
  return rand() * Math.min(cap, base * 2 ** attempt)
}

function retryAt(headers: Headers, now: number): number {
  const after = Number(headers.get('retry-after'))
  if (after > 0) return now + after * 1000
  const reset = Number(headers.get('x-ratelimit-reset'))
  if (reset > 0) return reset * 1000
  return now + 60_000 // GitHub docs: wait at least a minute when no header says otherwise
}

export async function githubGraphql(
  query: string,
  variables: Record<string, unknown>,
  opts: GithubClientOptions,
): Promise<GraphqlBody> {
  const {
    token,
    fetch: doFetch = fetch,
    timeoutMs = 8000, // under GitHub's own 10s limit
    maxRetries = 2,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    rand = Math.random,
    now = Date.now,
  } = opts

  let lastError = 'unknown error'
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) await sleep(backoffDelay(attempt - 1, rand))
    let res: Response
    try {
      res = await doFetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'user-agent': 'gitgalaxy',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e) // network error or timeout: retry
      continue
    }
    // Never retry a rate limit: retrying is what gets a token banned.
    if (res.status === 403 || res.status === 429)
      throw new GithubError('rate_limited', `GitHub ${res.status}`, retryAt(res.headers, now()))
    if (res.status >= 500) {
      lastError = `GitHub ${res.status}`
      continue
    }
    if (!res.ok) throw new GithubError('upstream', `GitHub ${res.status}`)
    const body = (await res.json()) as GraphqlBody
    if (body.errors?.some((e) => e.type === 'RATE_LIMITED'))
      throw new GithubError('rate_limited', 'GitHub GraphQL rate limit', retryAt(res.headers, now()))
    return body
  }
  throw new GithubError('upstream', lastError)
}
