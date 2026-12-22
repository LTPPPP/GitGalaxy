import { z } from 'zod'
import { SCHEMA_VERSION, type RepoActivity } from '@gitgalaxy/schema'
import { GithubError, githubGraphql, type GithubClientOptions } from './client'

export const ACTIVITY_BUCKETS = 48

const META = `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    databaseId name isPrivate isArchived createdAt pushedAt stargazerCount forkCount
    description homepageUrl diskUsage
    licenseInfo { spdxId }
    repositoryTopics(first: 10) { nodes { topic { name } } }
    watchers { totalCount }
    owner { login }
    issues { totalCount }
    openIssues: issues(states: OPEN) { totalCount }
    pullRequests { totalCount }
    openPullRequests: pullRequests(states: OPEN) { totalCount }
    mergedPullRequests: pullRequests(states: MERGED) { totalCount }
    releases(first: 100, orderBy: { field: CREATED_AT, direction: ASC }) { totalCount nodes { publishedAt } }
    languages(first: 6, orderBy: { field: SIZE, direction: DESC }) { totalSize edges { size node { name color } } }
    defaultBranchRef { target { ... on Commit { history { totalCount } } } }
  }
}`

const count = z.object({ totalCount: z.number() })
const metaSchema = z.object({
  repository: z
    .object({
      databaseId: z.number().nullable(),
      name: z.string(),
      isPrivate: z.boolean(),
      isArchived: z.boolean(),
      createdAt: z.string(),
      pushedAt: z.string().nullable(),
      stargazerCount: z.number(),
      forkCount: z.number(),
      description: z.string().nullish(),
      homepageUrl: z.string().nullish(),
      diskUsage: z.number().nullish(),
      licenseInfo: z.object({ spdxId: z.string().nullish() }).nullish(),
      repositoryTopics: z.object({ nodes: z.array(z.object({ topic: z.object({ name: z.string() }) }).nullable()) }),
      watchers: count,
      owner: z.object({ login: z.string() }),
      issues: count,
      openIssues: count,
      pullRequests: count,
      openPullRequests: count,
      mergedPullRequests: count,
      releases: z.object({
        totalCount: z.number(),
        nodes: z.array(z.object({ publishedAt: z.string().nullable() }).nullable()),
      }),
      languages: z.object({
        totalSize: z.number(),
        edges: z.array(z.object({ size: z.number(), node: z.object({ name: z.string(), color: z.string().nullable() }) })),
      }),
      // null for an empty repository
      defaultBranchRef: z.object({ target: z.object({ history: count.optional() }).nullable() }).nullable(),
    })
    .nullable(),
})
const historySchema = z.object({
  repository: z.object({
    defaultBranchRef: z.object({ target: z.record(z.string(), count) }),
  }),
})

/**
 * One request for the whole commit timeline: an aliased `history(until)` per slice boundary,
 * each asking only for a count. The cost does not grow with the number of commits.
 *
 * The counts are cumulative on purpose. `history(since, until)` undercounts when commit
 * dates are not monotonic along the branch (measured on a real repository: 36 returned
 * for a year that has 154 commits), while `until` alone is exact. Slices are differences.
 * It also means history older than the repository lands in the first slice instead of being lost.
 */
function historyQuery(start: number, end: number): string {
  const step = (end - start) / ACTIVITY_BUCKETS
  const slices = Array.from(
    { length: ACTIVITY_BUCKETS },
    (_, i) => `b${i}: history(until: "${new Date(start + (i + 1) * step).toISOString()}") { totalCount }`,
  )
  return `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { defaultBranchRef { target { ... on Commit { ${slices.join(' ')} } } } }
}`
}

/**
 * GraphQL has no contributor count. REST lists contributors one per page, so the number
 * of the last page in the Link header is the count. Best effort: null on any failure.
 */
async function contributorCount(owner: string, name: string, opts: GithubClientOptions): Promise<number | null> {
  try {
    const res = await (opts.fetch ?? fetch)(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/contributors?per_page=1&anon=true`,
      {
        headers: { authorization: `Bearer ${opts.token}`, accept: 'application/vnd.github+json', 'user-agent': 'gitgalaxy' },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
      },
    )
    if (!res.ok) return null
    const last = res.headers.get('link')?.match(/[?&]page=(\d+)>; rel="last"/)
    if (last) return Number(last[1])
    const page: unknown = await res.json()
    return Array.isArray(page) ? page.length : null // no Link header: zero or one contributor
  } catch {
    return null
  }
}

/** Returns null when the repository does not exist or is not public. Up to three GitHub calls. */
export async function fetchRepoActivity(
  owner: string,
  name: string,
  opts: GithubClientOptions,
): Promise<RepoActivity | null> {
  const fail = (body: { errors?: { message: string }[] }) =>
    new GithubError('upstream', body.errors?.[0]?.message ?? 'unexpected GitHub response')

  const metaBody = await githubGraphql(META, { owner, name }, opts)
  const meta = metaSchema.safeParse(metaBody.data)
  // GitHub answers an unknown repository with data.repository = null plus a NOT_FOUND error.
  if (!meta.success) throw fail(metaBody)
  const repo = meta.data.repository
  // The token may be able to see private repositories; this product is public-only.
  if (!repo || repo.isPrivate || repo.databaseId === null) return null

  const now = (opts.now ?? Date.now)()
  const start = Date.parse(repo.createdAt)
  let buckets: number[] = new Array(ACTIVITY_BUCKETS).fill(0)
  let contributors: number | null = 0
  if (repo.defaultBranchRef?.target?.history) {
    contributors = await contributorCount(repo.owner.login, repo.name, opts)
    const body = await githubGraphql(historyQuery(start, Math.max(now, start + 1)), { owner, name }, opts)
    const history = historySchema.safeParse(body.data)
    if (!history.success) throw fail(body)
    const target = history.data.repository.defaultBranchRef.target
    const upTo = (i: number) => (i < 0 ? 0 : (target[`b${i}`]?.totalCount ?? 0))
    buckets = buckets.map((_, i) => Math.max(0, upTo(i) - upTo(i - 1)))
  }

  const { totalSize, edges } = repo.languages
  return {
    schemaVersion: SCHEMA_VERSION,
    id: repo.databaseId,
    owner: repo.owner.login,
    name: repo.name,
    archived: repo.isArchived,
    createdAt: repo.createdAt,
    pushedAt: repo.pushedAt,
    stars: repo.stargazerCount,
    forks: repo.forkCount,
    issues: repo.issues.totalCount,
    pullRequests: repo.pullRequests.totalCount,
    releases: repo.releases.totalCount,
    commits: repo.defaultBranchRef?.target?.history?.totalCount ?? 0,
    description: repo.description || null,
    homepage: repo.homepageUrl || null,
    license: repo.licenseInfo?.spdxId || null,
    topics: repo.repositoryTopics.nodes.flatMap((n) => (n ? [n.topic.name] : [])),
    sizeKb: repo.diskUsage ?? 0,
    watchers: repo.watchers.totalCount,
    openIssues: repo.openIssues.totalCount,
    openPullRequests: repo.openPullRequests.totalCount,
    mergedPullRequests: repo.mergedPullRequests.totalCount,
    contributors,
    buckets,
    releaseDates: repo.releases.nodes.flatMap((n) => (n?.publishedAt ? [n.publishedAt] : [])),
    languages: edges.map((e) => ({ name: e.node.name, color: e.node.color, share: totalSize ? e.size / totalSize : 0 })),
    fetchedAt: new Date(now).toISOString(),
  }
}
