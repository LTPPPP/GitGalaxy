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
