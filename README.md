# GitGalaxy

**Every developer has a universe.** GitGalaxy turns a GitHub account into an interactive 3D galaxy: the account is the sun, every public repository is a planet, and what each planet looks like and how it moves comes from real repository data.

Live: https://gitgalaxy-five.vercel.app

## What you see

| In the galaxy | Comes from |
|---|---|
| Sun | the account; its profile README repository, if it has one |
| Planet size | stars |
| Planet colour | main language |
| Aura | stars |
| Temperature (lava glow or frozen poles) | time since the last push |
| Gas bands | repository size |
| Rings | the repository lists a homepage |
| Moons | forks |
| Asteroids | open issues |
| Orbit speed | how fast the repository has grown (size per day since creation) |
| Grey planet | archived |

Click a planet to follow it along its orbit and see its commits, contributors, stars, forks, issues, pull requests, releases, languages and commit timeline. The time machine replays the account's history, starting with a big bang.

## README badges

Two animated SVG cards can be embedded in any README. Replace the host with your own deployment if you run one.

```md
[![GitGalaxy](https://gitgalaxy-five.vercel.app/api/card/<username>)](https://gitgalaxy-five.vercel.app/galaxy/<username>)
[![Activity](https://gitgalaxy-five.vercel.app/api/card/<owner>/<repo>)](https://gitgalaxy-five.vercel.app/repo/<owner>/<repo>)
```

## Run it locally

Requirements: Node.js 24 and pnpm.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Without a `GITHUB_TOKEN` the app serves made-up demo data for every username, which is enough to work on the scene and the UI. To load real accounts, put a fine-grained personal access token with public read-only access in `apps/web/.env.local`. The token is used on the server only. Upstash Redis is optional; without it the cache lives in memory.

| Command | What it does |
|---|---|
| `pnpm dev` | development server |
| `pnpm test` | unit and property tests (Vitest) |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm build` | production build |
| `pnpm e2e` | browser tests (Playwright, demo data, no token needed) |

## How it is built

A pnpm workspace:

- `packages/galaxy-schema` — Zod schemas for everything that crosses a boundary, plus the cache and generator version numbers.
- `packages/galaxy-engine` — pure, deterministic functions: seeded hashing, layout, orbits, the data-to-appearance mappings, colours. No `three`, no React, no network, no randomness, no clock. The same account always produces the same galaxy.
- `packages/github-sdk` — GitHub GraphQL queries, pagination, retries, and a stale-while-revalidate cache.
- `apps/web` — Next.js App Router: pages, API routes, SVG cards, and the three.js scene (`apps/web/scene`), which draws every planet with instanced meshes and custom shaders.

`docs/research/` holds the research the design is based on. `GOAL.md`, `HANDOFF.md` and `lessons.md` track scope, current state and things learned the hard way.

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
