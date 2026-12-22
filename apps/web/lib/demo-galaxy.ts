import { pcg3d } from '@gitgalaxy/engine'
import { SCHEMA_VERSION, type Galaxy, type RepoActivity } from '@gitgalaxy/schema'

const LANGUAGES: [string, string][] = [
  ['TypeScript', '#3178c6'],
  ['JavaScript', '#f1e05a'],
  ['Python', '#3572A5'],
  ['Rust', '#dea584'],
  ['Go', '#00ADD8'],
  ['Java', '#b07219'],
]

/** Made-up galaxy so the explorer can be developed and tested without a GitHub token. */
export function demoGalaxy(login: string, count = 300): Galaxy {
  const planets = Array.from({ length: count }, (_, i) => {
    const [a, b, c] = pcg3d(i, 7, 13)
    const lang = a % 8 < LANGUAGES.length ? LANGUAGES[a % 8]! : null
    return {
      id: 1000 + i,
      name: `demo-repo-${i + 1}`,
      stars: Math.floor(10 ** ((b / 2 ** 32) ** 3 * 5)) - 1, // most small, a few huge
      forks: c % 50,
      archived: c % 11 === 0,
      fork: false,
      createdAt: new Date(Date.UTC(2014, 0, 1) + i * 14 * 86_400_000).toISOString(),
      pushedAt: null,
      language: lang?.[0] ?? null,
      languageColor: lang?.[1] ?? null,
    }
  })
  return {
    schemaVersion: SCHEMA_VERSION,
    owner: { id: 1, login, name: `${login} (demo data)`, avatarUrl: '', followers: 0 },
    planets,
    totalRepos: count,
    truncated: false,
    fetchedAt: '2026-01-01T00:00:00.000Z',
  }
}

/** Made-up repository history for development without a token. Deterministic. */
export function demoRepoActivity(owner: string, name: string): RepoActivity {
  const buckets = Array.from({ length: 48 }, (_, i) =>
    Math.round(40 + 35 * Math.sin(i / 3) + (pcg3d(i, name.length, 7)[0] % 30) + (i > 30 ? (i - 30) * 6 : 0)),
  )
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 1,
    owner,
    name: `${name} (demo data)`,
    archived: false,
    createdAt: '2018-01-01T00:00:00.000Z',
    pushedAt: '2025-12-20T00:00:00.000Z',
    stars: 12_345,
    forks: 678,
    issues: 910,
    pullRequests: 1_112,
    releases: 14,
    commits: buckets.reduce((a, b) => a + b, 0),
    buckets,
    releaseDates: Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2018, 6 + i * 6, 1)).toISOString()),
    languages: [
      { name: 'TypeScript', color: '#3178c6', share: 0.7 },
      { name: 'Rust', color: '#dea584', share: 0.2 },
      { name: 'Shell', color: '#89e051', share: 0.1 },
    ],
    fetchedAt: '2026-01-01T00:00:00.000Z',
  }
}
