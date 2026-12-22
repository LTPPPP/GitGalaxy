# HANDOFF

Updated: 2026-12-22

## State

- `origin/main` is at `0dbd032`, CI green. Not committed yet: camera follow, "Hide orbits", panel on the right, README badges section, animated SVG cards, time machine big bang, and the open-source files and English documentation.
- Locally `pnpm test` (38 tests), `pnpm typecheck`, `pnpm build` and `pnpm e2e` (3 tests) pass.
- The deployment at `https://gitgalaxy-vn.vercel.app` loads real GitHub data (the old `gitgalaxy-five.vercel.app` address no longer exists). `/api/health` reports `githubToken: true` but `cache: memory`: Upstash is not connected, so the cache is per server instance and does not survive restarts.
- The SDK was run against real GitHub through `gh`: a 53-repository account in 2.5 s, a 248-repository organization in 6.8 s, a 1,000-repository organization (10 pages) in 28 s.
- The GitHub repository is still private.

## Structure

- `packages/galaxy-schema` — Zod schemas (`Galaxy`, `Planet`, `RepoActivity`, `usernameSchema`, `repoNameSchema`), `SCHEMA_VERSION`, `GENERATOR_VERSION`.
- `packages/galaxy-engine` — pure, depends only on the schema:
  - `seed.ts`: `pcg3d`, `seedFromId`, `rand01`, `Channel` (never renumber a channel).
  - `layout.ts`: `layoutGalaxy` (append-only Vogel spiral, oldest repository first, innermost 4 slots left empty for the sun), `planetsExistingAt`, `galaxyRadius`, `splitSun`, `orbitsOf`, `orbitPositions`.
  - `mapping.ts`: `planetRadius`, `moonCount`, `planetHeat`, `planetAura`, `planetGas`, `asteroidCount`, `planetPace`.
  - `color.ts`: Oklab normalisation, `planetColors`, `OKABE_ITO`. `raySphere.ts`: picking.
- `packages/github-sdk` — `client.ts` (`githubGraphql`: 8 s timeout, retries with jitter, never retries a rate limit), `repositories.ts` (`fetchUserGalaxy`, via `repositoryOwner` so users and organizations both work), `repo-activity.ts` (`fetchRepoActivity`), `cache.ts` (`getOrRevalidate`: XFetch + stale, injected store).
- `apps/web` — Next.js App Router:
  - `lib/galaxy.ts`: `viaGithub` (token check, rate limit, back-off when GitHub quota runs out), `getGalaxy`, `getRepoActivity`. `lib/demo-galaxy.ts`: made-up data when there is no token outside production.
  - `lib/repo-card.ts`: `cardFrame` (shared background, stars, border and all CSS animation, classes prefixed `gg-`) and `repoCardSvg`.
  - Routes: `/api/galaxy/[username]`, `/api/repo/[owner]/[name]`, `/api/card/[username]`, `/api/card/[username]/[repo]`, `/api/og/[username]`, `/api/health`.
  - Pages: `/` (landing), `/galaxy/[username]`, `/repo/[owner]/[name]`.
  - `components/`: `GalaxyExplorer` (panel, toggles, legend, badges), `RepoDetails`, `TimeMachine`, `GalaxyMap2D`.
  - `scene/GalaxyCanvas.tsx`: `Motion` (clocks), `useFollow` (instances follow their planets), `Planets`, `Satellites` (moons and asteroids), `Rings`, `Auras`, `Sun`, `Orbits`, `Halo`, `BigBang`, `CameraRig`. `scene/planet-material.ts`: shaders.

## How the scene works

- Planet positions are computed once per frame into one shared array (`orbit.live`); every `InstancedMesh` rewrites only the translation of its instance matrices from it, and picking reads the same array.
- The layout is ordered by creation date, so "the galaxy at time T" is a prefix of it: the time machine only sets `InstancedMesh.count`.
- Selecting a planet does not stop the orbits: `CameraRig` adds the planet's movement to the camera and its target every frame.
- A planet born during playback is scaled towards the origin for 1.4 s in the vertex shader (`aBorn`), so it grows and flies out from the sun. Moons, rings, asteroids and auras join after that delay (`useLate`). Rewinding to the start mounts `BigBang`.
- With motion off (button or `prefers-reduced-motion`) the canvas renders on demand only.
- Still images (SVG cards, share image, 2D map, landing) draw the galaxy at time 0 with a sun dot.

## Known limits

- Rings mean "has a homepage", not releases: counting releases for every repository makes the GitHub query fail for large organizations.
- Orbit speed uses size per day, not commits per day: the galaxy query has no commit counts.
- A 1,000-repository account takes about 30 s on a cold load.
- Planets on neighbouring orbits pass through each other in dense galaxies. Above 300 planets only 12 flat guide circles are drawn instead of one orbit line per planet.
- Commits are counted on the default branch only; no star history; at most 100 release marks; very large repositories (for example `torvalds/linux`) time out on GitHub's side.
- The time machine replays creation dates only; sizes always show today's stars; deleted repositories do not appear.
- FPS has not been measured. Safari, Firefox and real phones have not been tested. The cards have not been checked in a real README on github.com.
- The Okabe–Ito hex values were written from memory and not checked against the source.
- The in-memory cache used without Upstash ignores TTLs: development only. The dev server keeps demo galaxies in it, so after changing `demo-galaxy.ts` try a username that is not cached yet.
- `metadataBase` is not set; the share image URL resolved to the right domain on the deployment.
- `.specify/` (GitHub Spec Kit) was added by the maintainer and is not committed; leave it alone unless asked.

## Differences from docs/research/REPORT.md

- No Octokit: one GraphQL POST with `fetch` is enough.
- No Zustand: selection state is `useState` in `GalaxyExplorer`.
- No drei: `OrbitControls` comes from `three/addons`.
- Noise is value noise on a `pcg3d` lattice hash, not simplex.
- `reversedDepthBuffer` is not enabled; dynamic near/far only.
- No `Moon`/`Connection` in the schema; `forks` lives on `Planet`. Only `primaryLanguage` per planet.

## Run

```
cp apps/web/.env.example apps/web/.env.local   # optional: add GITHUB_TOKEN
pnpm install && pnpm test && pnpm typecheck && pnpm build
pnpm dev
```

If another `next dev` already runs in `apps/web`, run the browser tests against it with `E2E_PORT=<its port> pnpm e2e`.

## Next steps

1. Commit and push; after the deployment updates, check `/api/health`, a real galaxy and the cards.
2. Make the repository public once the maintainer confirms.
3. Measure FPS and test on real devices, then the remaining items in GOAL.md.
