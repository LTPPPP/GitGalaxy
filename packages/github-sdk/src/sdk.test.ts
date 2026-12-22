import { expect, test, vi } from 'vitest'
import { repoActivitySchema, galaxySchema } from '@gitgalaxy/schema'
import {
  backoffDelay,
  fetchRepoActivity,
  fetchUserGalaxy,
  getOrRevalidate,
  GithubError,
  githubGraphql,
  shouldRefreshEarly,
  type CacheStore,
} from './index'

const json = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init)
const base = { token: 't', sleep: async () => {}, rand: () => 0.5 }

// ---- client ----

test('backoff uses full jitter under a cap', () => {
  expect(backoffDelay(0, () => 0.5)).toBe(125)
  expect(backoffDelay(10, () => 1)).toBe(2000)
})

test('retries 5xx and network errors, then succeeds', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 502 }))
    .mockRejectedValueOnce(new Error('socket hang up'))
    .mockResolvedValueOnce(json({ data: { ok: 1 } }))
  expect(await githubGraphql('q', {}, { ...base, fetch })).toEqual({ data: { ok: 1 } })
  expect(fetch).toHaveBeenCalledTimes(3)
})

test('gives up after maxRetries', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('', { status: 500 }))
  await expect(githubGraphql('q', {}, { ...base, fetch })).rejects.toMatchObject({ kind: 'upstream' })
  expect(fetch).toHaveBeenCalledTimes(3)
})

test('rate limit is not retried and carries the reset time', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response('', { status: 403, headers: { 'x-ratelimit-reset': '2000' } }))
  const err = await githubGraphql('q', {}, { ...base, fetch }).catch((e) => e)
  expect(err).toBeInstanceOf(GithubError)
  expect(err).toMatchObject({ kind: 'rate_limited', retryAt: 2_000_000 })
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('GraphQL RATE_LIMITED error in a 200 response is a rate limit', async () => {
  const fetch = vi.fn().mockResolvedValue(json({ errors: [{ type: 'RATE_LIMITED', message: 'x' }] }))
  await expect(githubGraphql('q', {}, { ...base, fetch, now: () => 0 })).rejects.toMatchObject({
    kind: 'rate_limited',
    retryAt: 60_000,
  })
})

// ---- repositories ----

const node = (id: number) => ({
  databaseId: id,
  name: `repo${id}`,
  stargazerCount: id,
  forkCount: 0,
  isArchived: false,
  isFork: false,
  createdAt: '2020-01-01T00:00:00Z',
  pushedAt: null,
  primaryLanguage: id % 2 ? { name: 'Rust', color: '#dea584' } : null,
})
const page = (ids: number[], next: string | null, extra: object = {}) =>
  json({
    data: {
      repositoryOwner: {
        login: 'octo',
        avatarUrl: 'https://a/1',
        databaseId: 9,
        name: null,
        ...extra,
        repositories: {
          totalCount: 5,
          pageInfo: { hasNextPage: next !== null, endCursor: next },
          nodes: [...ids.map(node), null],
        },
      },
    },
  })

test('paginates sequentially and normalizes to a valid Galaxy', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(page([1, 2, 3], 'c1', { followers: { totalCount: 7 } }))
    .mockResolvedValueOnce(page([4, 5], null, { followers: { totalCount: 7 } }))
  const galaxy = await fetchUserGalaxy('octo', { ...base, fetch })
  expect(galaxySchema.safeParse(galaxy).success).toBe(true)
  expect(galaxy!.planets.map((p) => p.id)).toEqual([1, 2, 3, 4, 5])
  expect(galaxy!.owner).toMatchObject({ id: 9, followers: 7 })
  expect(galaxy!.truncated).toBe(false)
  expect(JSON.parse(fetch.mock.calls[1]![1].body).variables.cursor).toBe('c1')
})

test('stops at maxRepos and marks the galaxy truncated', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(page([1, 2, 3], 'c1'))
  const galaxy = await fetchUserGalaxy('octo', { ...base, fetch, maxRepos: 2 })
  expect(galaxy!.planets).toHaveLength(2)
  expect(galaxy!.truncated).toBe(true)
  expect(galaxy!.owner.followers).toBeNull() // organization: no followers field
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('unknown owner is null; malformed response is an upstream error', async () => {
  const missing = vi.fn().mockResolvedValue(json({ data: { repositoryOwner: null } }))
  expect(await fetchUserGalaxy('nobody', { ...base, fetch: missing })).toBeNull()
  const broken = vi.fn().mockResolvedValue(json({ errors: [{ message: 'boom' }] }))
  await expect(fetchUserGalaxy('x', { ...base, fetch: broken })).rejects.toMatchObject({
    kind: 'upstream',
    message: 'boom',
  })
})

// ---- cache ----

function memoryStore() {
  const map = new Map<string, string>()
  const store: CacheStore = {
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
  }
  return { map, store }
}
const parse = (raw: unknown) => (typeof raw === 'number' || raw === null ? raw : undefined)

test('shouldRefreshEarly: never long before expiry, always after it', () => {
  expect(shouldRefreshEarly(0, 10_000, 100, 1, () => 0.5)).toBe(false)
  expect(shouldRefreshEarly(10_000, 10_000, 100, 1, () => 0.5)).toBe(true)
  expect(shouldRefreshEarly(9_950, 10_000, 100, 1, () => 0.5)).toBe(true) // 100 * ln(2) = 69ms early
})

test('miss loads and stores; fresh hit does not load again', async () => {
  const { store } = memoryStore()
  const loader = vi.fn().mockResolvedValue(1)
  const opts = { softTtlMs: 1000, hardTtlSec: 60, parse, now: () => 0, rand: () => 0.5 }
  expect(await getOrRevalidate(store, 'k', loader, opts)).toEqual({ value: 1, stale: false })
  expect(await getOrRevalidate(store, 'k', loader, opts)).toEqual({ value: 1, stale: false })
  expect(loader).toHaveBeenCalledTimes(1)
})

test('expired entry is served stale and refreshed in the background', async () => {
  const { store } = memoryStore()
  let t = 0
  const opts = { softTtlMs: 1000, hardTtlSec: 60, parse, now: () => t, rand: () => 0.5 }
  await getOrRevalidate(store, 'k', async () => 1, opts)
  t = 5000
  let task: (() => Promise<void>) | undefined
  const defer = (fn: () => Promise<void>) => void (task = fn)
  expect(await getOrRevalidate(store, 'k', async () => 2, { ...opts, defer })).toEqual({ value: 1, stale: true })
  await task!()
  expect(await getOrRevalidate(store, 'k', async () => 3, opts)).toEqual({ value: 2, stale: false })
})

test('failed refresh keeps serving the old value', async () => {
  const { store } = memoryStore()
  let t = 0
  const opts = { softTtlMs: 1000, hardTtlSec: 60, parse, now: () => t, rand: () => 0.5 }
  await getOrRevalidate(store, 'k', async () => 1, opts)
  t = 5000
  const failing = () => Promise.reject(new GithubError('upstream', 'down'))
  let task: (() => Promise<void>) | undefined
  const result = await getOrRevalidate(store, 'k', failing, { ...opts, defer: (fn) => void (task = fn) })
  await task!()
  expect(result).toEqual({ value: 1, stale: true })
  expect((await getOrRevalidate(store, 'k', failing, { ...opts, defer: () => {} })).value).toBe(1)
})

test('entry that fails validation is a miss; cold-miss errors propagate', async () => {
  const { map, store } = memoryStore()
  map.set('k', JSON.stringify({ v: 'old-schema', delta: 0, softExpiry: 1e15 }))
  const opts = { softTtlMs: 1000, hardTtlSec: 60, parse }
  expect((await getOrRevalidate(store, 'k', async () => 4, opts)).value).toBe(4)
  await expect(getOrRevalidate(store, 'cold', () => Promise.reject(new Error('x')), opts)).rejects.toThrow('x')
})

test('null (not found) is cached, with its own soft TTL', async () => {
  const { map, store } = memoryStore()
  const loader = vi.fn().mockResolvedValue(null)
  const opts = { softTtlMs: (v: number | null) => (v === null ? 10 : 1000), hardTtlSec: 60, parse, now: () => 0 }
  await getOrRevalidate(store, 'k', loader, opts)
  await getOrRevalidate(store, 'k', loader, opts)
  expect(loader).toHaveBeenCalledTimes(1)
  expect(JSON.parse(map.get('k')!).softExpiry).toBe(10)
})

// ---- repo activity ----

const repoMeta = (extra: object = {}) => ({
  databaseId: 77,
  name: 'Hello',
  isPrivate: false,
  isArchived: false,
  createdAt: '2020-01-01T00:00:00Z',
  pushedAt: '2024-01-01T00:00:00Z',
  stargazerCount: 5,
  forkCount: 2,
  owner: { login: 'Octo' },
  description: 'Says hello',
  homepageUrl: '',
  diskUsage: 2048,
  licenseInfo: { spdxId: 'MIT' },
  repositoryTopics: { nodes: [{ topic: { name: 'demo' } }, null] },
  watchers: { totalCount: 6 },
  issues: { totalCount: 3 },
  openIssues: { totalCount: 1 },
  pullRequests: { totalCount: 4 },
  openPullRequests: { totalCount: 1 },
  mergedPullRequests: { totalCount: 2 },
  releases: { totalCount: 2, nodes: [{ publishedAt: '2021-01-01T00:00:00Z' }, { publishedAt: null }, null] },
  languages: {
    totalSize: 100,
    edges: [
      { size: 75, node: { name: 'Rust', color: '#dea584' } },
      { size: 25, node: { name: 'Shell', color: null } },
    ],
  },
  defaultBranchRef: { target: { history: { totalCount: 96 } } },
  ...extra,
})

test('repo activity: slices are differences of cumulative until-only counts', async () => {
  // Cumulative: 0, 1, 3, 6, ... so slice i holds i commits.
  const slices = Object.fromEntries(Array.from({ length: 48 }, (_, i) => [`b${i}`, { totalCount: (i * (i + 1)) / 2 }]))
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(json({ data: { repository: repoMeta() } }))
    .mockResolvedValueOnce(
      new Response('[{}]', {
        headers: { link: '<https://api.github.com/x?per_page=1&anon=true&page=2>; rel="next", <https://api.github.com/x?per_page=1&anon=true&page=17>; rel="last"' },
      }),
    )
    .mockResolvedValueOnce(json({ data: { repository: { defaultBranchRef: { target: slices } } } }))
  const activity = await fetchRepoActivity('octo', 'hello', { ...base, fetch, now: () => Date.UTC(2024, 0, 1) })

  expect(repoActivitySchema.safeParse(activity).success).toBe(true)
  expect(activity).toMatchObject({ id: 77, owner: 'Octo', name: 'Hello', commits: 96, releases: 2 })
  expect(activity).toMatchObject({ contributors: 17, license: 'MIT', homepage: null, topics: ['demo'], sizeKb: 2048 })
  expect(fetch.mock.calls[1]![0]).toBe('https://api.github.com/repos/Octo/Hello/contributors?per_page=1&anon=true')
  expect(activity!.buckets).toEqual(Array.from({ length: 48 }, (_, i) => i))
  expect(activity!.releaseDates).toEqual(['2021-01-01T00:00:00Z'])
  expect(activity!.languages.map((l) => l.share)).toEqual([0.75, 0.25])

  const query: string = JSON.parse(fetch.mock.calls[2]![1].body).query
  expect(query.match(/history\(/g)).toHaveLength(48)
  expect(query).not.toContain('since') // since+until undercounts on real GitHub
  expect(query).toContain('b0: history(until: "2020-01-31T10:30:00.000Z")')
  expect(query).toContain('b47: history(until: "2024-01-01T00:00:00.000Z")') // last boundary is now
})

test('repo activity: private and missing repositories are null; empty repositories cost one call', async () => {
  const privateRepo = vi.fn().mockResolvedValue(json({ data: { repository: repoMeta({ isPrivate: true }) } }))
  expect(await fetchRepoActivity('octo', 'secret', { ...base, fetch: privateRepo })).toBeNull()
  expect(privateRepo).toHaveBeenCalledTimes(1)

  const missing = vi
    .fn()
    .mockResolvedValue(json({ data: { repository: null }, errors: [{ type: 'NOT_FOUND', message: 'nope' }] }))
  expect(await fetchRepoActivity('octo', 'nope', { ...base, fetch: missing })).toBeNull()

  const empty = vi.fn().mockResolvedValue(json({ data: { repository: repoMeta({ defaultBranchRef: null }) } }))
  const activity = await fetchRepoActivity('octo', 'empty', { ...base, fetch: empty })
  expect(activity).toMatchObject({ commits: 0 })
  expect(activity!.buckets.every((n) => n === 0)).toBe(true)
  expect(empty).toHaveBeenCalledTimes(1)
})
