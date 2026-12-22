import { z } from 'zod'

/** Bump on any incompatible change to the cached payload; it is part of every cache key. */
export const SCHEMA_VERSION = 1
/** Bump on any change to hashing, channels or layout: shared links depend on the output. */
export const GENERATOR_VERSION = 1

// GitHub's rule: 1-39 chars, alphanumeric or single hyphens, no leading/trailing hyphen.
export const usernameSchema = z
  .string()
  .regex(/^[a-zA-Z\d](?:[a-zA-Z\d]|-(?=[a-zA-Z\d])){0,38}$/)
  .transform((s) => s.toLowerCase())

export const planetSchema = z.object({
  id: z.number().int().nonnegative(),
  name: z.string(),
  stars: z.number().int().nonnegative(),
  forks: z.number().int().nonnegative(),
  archived: z.boolean(),
  fork: z.boolean(),
  createdAt: z.string(),
  pushedAt: z.string().nullable(),
  language: z.string().nullable(),
  languageColor: z.string().nullable(),
})
export type Planet = z.infer<typeof planetSchema>

export const galaxySchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  owner: z.object({
    id: z.number().int().nonnegative(),
    login: z.string(),
    name: z.string().nullable(),
    avatarUrl: z.string(),
    followers: z.number().int().nonnegative().nullable(), // null for organizations
  }),
  planets: z.array(planetSchema),
  totalRepos: z.number().int().nonnegative(),
  truncated: z.boolean(),
  fetchedAt: z.string(),
})
export type Galaxy = z.infer<typeof galaxySchema>

/** GitHub repository name. Lowercased so one repo is one cache entry (names are case-insensitive). */
export const repoNameSchema = z
  .string()
  .regex(/^(?!\.{1,2}$)[\w.-]{1,100}$/)
  .transform((s) => s.toLowerCase())

/** A repository's whole life: totals, plus commits counted in equal slices of time from creation to now. */
export const repoActivitySchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.number(),
  owner: z.string(),
  name: z.string(),
  archived: z.boolean(),
  createdAt: z.string(),
  pushedAt: z.string().nullable(),
  stars: z.number(),
  forks: z.number(),
  issues: z.number(),
  pullRequests: z.number(),
  releases: z.number(),
  commits: z.number(),
  /** Commits on the default branch per slice; the slices split [createdAt, fetchedAt] evenly. */
  buckets: z.array(z.number()),
  /** Publication dates of up to 100 releases, oldest first. */
  releaseDates: z.array(z.string()),
  languages: z.array(z.object({ name: z.string(), color: z.string().nullable(), share: z.number() })),
  fetchedAt: z.string(),
})
export type RepoActivity = z.infer<typeof repoActivitySchema>
