import { z } from 'zod'
import { SCHEMA_VERSION, type RepoActivity } from '@gitgalaxy/schema'
import { GithubError, githubGraphql, type GithubClientOptions } from './client'

export const ACTIVITY_BUCKETS = 48

const META = `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    databaseId name isPrivate isArchived createdAt pushedAt stargazerCount forkCount
    owner { login }
    issues { totalCount }
    pullRequests { totalCount }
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
      owner: z.object({ login: z.string() }),
      issues: count,
      pullRequests: count,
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
 * One request for the whole commit timeline: an aliased `history(since, until)` per time
 * slice, each asking only for a count. The cost does not grow with the number of commits.
 */
function historyQuery(start: number, end: number): string {
  const step = (end - start) / ACTIVITY_BUCKETS
  const iso = (t: number) => new Date(t).toISOString()
  const slices = Array.from({ length: ACTIVITY_BUCKETS }, (_, i) => {
    // The first slice has no lower bound: imported history can be older than the repository.
    const since = i === 0 ? '' : `since: "${iso(start + i * step)}", `
    return `b${i}: history(${since}until: "${iso(start + (i + 1) * step)}") { totalCount }`
  })
  return `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { defaultBranchRef { target { ... on Commit { ${slices.join(' ')} } } } }
}`
}

/** Returns null when the repository does not exist or is not public. Two GitHub calls. */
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
  if (repo.defaultBranchRef?.target?.history) {
    const body = await githubGraphql(historyQuery(start, Math.max(now, start + 1)), { owner, name }, opts)
    const history = historySchema.safeParse(body.data)
    if (!history.success) throw fail(body)
    const target = history.data.repository.defaultBranchRef.target
    buckets = buckets.map((_, i) => target[`b${i}`]?.totalCount ?? 0)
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
    buckets,
    releaseDates: repo.releases.nodes.flatMap((n) => (n?.publishedAt ? [n.publishedAt] : [])),
    languages: edges.map((e) => ({ name: e.node.name, color: e.node.color, share: totalSize ? e.size / totalSize : 0 })),
    fetchedAt: new Date(now).toISOString(),
  }
}
