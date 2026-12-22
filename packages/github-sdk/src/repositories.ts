import { z } from 'zod'
import { SCHEMA_VERSION, type Galaxy, type Planet } from '@gitgalaxy/schema'
import { GithubError, githubGraphql, type GithubClientOptions } from './client'

// repositoryOwner, not user: organizations (e.g. "vercel") are galaxies too.
// Stars first so that truncating at maxRepos keeps the most significant planets.
const QUERY = `query($login: String!, $cursor: String) {
  repositoryOwner(login: $login) {
    login
    avatarUrl
    ... on User { databaseId name followers { totalCount } }
    ... on Organization { databaseId name }
    repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, privacy: PUBLIC,
                 orderBy: { field: STARGAZERS, direction: DESC }) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        databaseId name stargazerCount forkCount isArchived isFork createdAt pushedAt
        primaryLanguage { name color }
        diskUsage homepageUrl
        issues(states: OPEN) { totalCount }
      }
    }
  }
}`

// Deliberately absent from the query: releases { totalCount }. Across 100 repositories it
// makes GitHub time out for large organizations (measured); open issues and size are cheap.
// Only the fields we use; validated because GitHub's response is a trust boundary.
const ownerSchema = z.object({
  login: z.string(),
  avatarUrl: z.string(),
  databaseId: z.number(),
  name: z.string().nullish(),
  followers: z.object({ totalCount: z.number() }).optional(),
  repositories: z.object({
    totalCount: z.number(),
    pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
    nodes: z.array(
      z
        .object({
          databaseId: z.number().nullable(),
          name: z.string(),
          stargazerCount: z.number(),
          forkCount: z.number(),
          isArchived: z.boolean(),
          isFork: z.boolean(),
          createdAt: z.string(),
          pushedAt: z.string().nullable(),
          primaryLanguage: z.object({ name: z.string(), color: z.string().nullable() }).nullable(),
          diskUsage: z.number().nullish(),
          homepageUrl: z.string().nullish(),
          issues: z.object({ totalCount: z.number() }).optional(),
        })
        .nullable(),
    ),
  }),
})
const bodySchema = z.object({ repositoryOwner: ownerSchema.nullable() })

export interface FetchGalaxyOptions extends GithubClientOptions {
  /** Caps both the planet count and the GitHub calls one galaxy can cost (100 repos per call). */
  maxRepos?: number
}

/** Returns null when no such user or organization exists. */
export async function fetchUserGalaxy(login: string, opts: FetchGalaxyOptions): Promise<Galaxy | null> {
  const { maxRepos = 1000 } = opts
  const planets: Planet[] = []
  let cursor: string | null = null
  for (;;) {
    const body = await githubGraphql(QUERY, { login, cursor }, opts)
    const parsed = bodySchema.safeParse(body.data)
    if (!parsed.success)
      throw new GithubError('upstream', body.errors?.[0]?.message ?? 'unexpected GitHub response')
    const owner = parsed.data.repositoryOwner
    if (!owner) return null

    for (const n of owner.repositories.nodes) {
      if (!n || n.databaseId === null) continue
      planets.push({
        id: n.databaseId,
        name: n.name,
        stars: n.stargazerCount,
        forks: n.forkCount,
        archived: n.isArchived,
        fork: n.isFork,
        createdAt: n.createdAt,
        pushedAt: n.pushedAt,
        language: n.primaryLanguage?.name ?? null,
        languageColor: n.primaryLanguage?.color ?? null,
        sizeKb: n.diskUsage ?? 0,
        openIssues: n.issues?.totalCount ?? 0,
        hasHomepage: Boolean(n.homepageUrl),
      })
    }

    const { hasNextPage, endCursor } = owner.repositories.pageInfo
    if (hasNextPage && endCursor && planets.length < maxRepos) {
      cursor = endCursor // sequential on purpose: GitHub asks clients not to paginate concurrently
      continue
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      owner: {
        id: owner.databaseId,
        login: owner.login,
        name: owner.name ?? null,
        avatarUrl: owner.avatarUrl,
        followers: owner.followers?.totalCount ?? null,
      },
      planets: planets.slice(0, maxRepos),
      totalRepos: owner.repositories.totalCount,
      truncated: hasNextPage || planets.length > maxRepos,
      fetchedAt: new Date((opts.now ?? Date.now)()).toISOString(),
    }
  }
}
