# GOAL

## Overall goal

GitGalaxy v0.1.0: **enter a GitHub username → generate a 3D galaxy → explore the repositories → share the galaxy.**
Open source (MIT), one developer, 30 days, $0 a month on free tiers.

KPIs to benchmark (not measured yet): 60 FPS on desktop, 1,000+ planets in one scene, and "cached load < 1 s" split into LCP, time-to-first-planet, INP, CLS, and frame time p50/p95/p99.

Out of scope for v0.1.0: sign-in, leaderboard, AI, multiplayer, Space Adventure, GitHub Universe, Galaxy Comparison.

## Done: deep research → implementation plan

- [x] 01–06: six research reports in `docs/research/`
- [x] 07: independent cross-verification (`docs/research/07-verification.md`)
- [x] Summary report `docs/research/REPORT.md`: ranking, top 5, target architecture, roadmap

## Done: Phase 1 — quick wins

- [x] pnpm workspace, CI (`.github/workflows/ci.yml`)
- [x] `packages/galaxy-schema`: Zod schemas, `SCHEMA_VERSION`, `GENERATOR_VERSION`
- [x] `packages/galaxy-engine`: `pcg3d` + golden test, `layoutGalaxy`, `planetRadius`
- [x] `packages/github-sdk`: GraphQL query, `githubGraphql`, `fetchUserGalaxy`, `getOrRevalidate`
- [x] `apps/web`: `/api/galaxy/[username]` (CDN headers, cache, rate limit), `/api/health`
- [x] Deployed on Vercel and loading real GitHub data

## Done: Phase 2

- [x] `/galaxy/[username]`: repository list as HTML (`GalaxyExplorer`) + lazily loaded canvas
- [x] `apps/web/scene/`: one `InstancedMesh` for all planets, starfield, ray–sphere picking, dynamic near/far
- [x] Camera: orbit controls, van Wijk fly-to (`d3-interpolate`), cut instead of fly under `prefers-reduced-motion`
- [x] Planet shader: integer-hash value noise, wrapped diffuse, Fresnel rim, dead planets for archived repositories
- [x] Home page with a username form; demo data in development without `GITHUB_TOKEN`
- [x] Language colours normalised in Oklab for a dark background + Okabe–Ito palette for colour-blind users
- [x] Moons for forks (log scale, at most 8)
- [x] `GalaxyMap2D` (SVG): used automatically without WebGL2, and available as a toggle

## Done: Phase 3

- [x] Time machine: slider + Play/Pause + chart of repository count over time; replays creation dates only
- [x] Share image `/api/og/[username]` (1200×630) + Open Graph / Twitter tags
- [x] Enforced rate limit: 30 uncached galaxy loads per minute per IP, 429 + `Retry-After`
- [x] Property tests for the engine; Playwright smoke tests (`pnpm e2e`) in CI on demo data

## Done: README cards and repository activity

- [x] `/api/card/[username]`: SVG card of the galaxy, embeddable in a README
- [x] `fetchRepoActivity`: lifetime commits in 48 time slices from one query, releases, languages, totals; public repositories only
- [x] `/api/card/[owner]/[repo]`: SVG activity card; `/repo/[owner]/[name]`: activity page
- [x] Both cards redrawn with CSS animation (twinkling stars, drifting nebula, tilted galaxy turning around its sun in 5 rings, chart growing in, pulsing "now" marker)
- [x] "README badges" section in the panel: preview, "Copy Markdown", a second badge for the selected repository

## Done: landing page

- [x] Space-themed home page: twinkling stars, nebula, a real galaxy disc from the engine, comet, staggered entrance; all off under `prefers-reduced-motion`

## Done: tested against real GitHub

- [x] SDK run through `gh api graphql`: a 53-repository user and a 248-repository organization (3 pages) parse correctly
- [x] Commit counts over time use cumulative `history(until)`; 53/53 repositories match their total

## Done: repository details and planet traits

- [x] Clicking a planet loads full details on demand (commits, contributors, stars, forks, watchers, issues, pull requests, releases, size, license, dates, languages, topics, commit timeline)
- [x] Appearance from data: temperature = last push, aura = stars, gas bands = size, rings = has a homepage, asteroids = open issues, moons = forks
- [x] `/api/repo/[owner]/[name]` (JSON); `SCHEMA_VERSION = 2`

## Done: sun, orbits, motion

- [x] Sun at the centre = the account; clicking it selects the profile README repository (the one named like the account) if there is one; that repository is not a planet
- [x] Every planet has its own circular orbit around the sun, tilted any way up to vertical; speed follows how fast the repository has grown (kB per day since creation, log scale); planets spin; light comes from the sun
- [x] Selecting a planet flies the camera to it and follows it while it keeps moving
- [x] Orbit lines with a "Hide orbits" toggle; "Pause motion"; motion off by default under reduced motion; `GENERATOR_VERSION = 2`
- [x] "Full screen": hides the panel, "Show panel" or Esc brings it back; the panel sits on the right
- [x] Time machine big bang: rewinding to the start sets off a flash, shockwave and sparks, and each planet is born flying out from the centre

## Done: open source

- [x] `README.md`, `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue and pull request templates
- [x] All documentation in English, including `docs/research/`

## Next

Needs the maintainer:

- [ ] Make the GitHub repository public
- [ ] Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on Vercel: `/api/health` reports `cache: memory`
- [ ] Check the cards in a real README on github.com
- [ ] Choose where RUM data (Web Vitals + FPS) goes

Remaining:

- [ ] Benchmark on real phones; measure FPS with all layers
- [ ] Test on Safari and Firefox
- [ ] CPU↔GPU hash test; `no-restricted-imports` lint for `three` in the engine

Later: `HeroPlanet` LOD, pan/zoom for the 2D map, adaptive DPR, time machine tier 2 (star history).

## Rules

- Only implement S/A tier methods (>= 80/100). Proven > fashionable. Simple and measurable > complex.
- Anything that could not be verified is marked "Not verified". Estimates are labelled "Estimated impact".
- `galaxy-engine` depends only on `galaxy-schema`: no `three`, `react`, `fetch`, `Math.random`, `Date.now`.
- Changing the generator or the layout requires bumping `GENERATOR_VERSION`.
- Agents must keep GOAL.md, lessons.md and HANDOFF.md up to date when the state changes.
