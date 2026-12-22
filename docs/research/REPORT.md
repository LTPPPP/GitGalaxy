# GitGalaxy — Research Report & Implementation Plan

Date: 2026-12-22 · Status: research and cross-verification are complete; not a single line of code exists yet, and every performance figure for GitGalaxy is an estimate.

This report consolidates six detailed reports. The full comparison tables for every candidate, the verification logs and the reference records (authors, DOI, citation, CORE) are in each file:

| File | Scope |
|---|---|
| [01-github-data-layer.md](01-github-data-layer.md) | GitHub API, cache, resilience, rate limit, Time Machine data |
| [02-rendering-performance.md](02-rendering-performance.md) | Instancing, WebGL2/WebGPU, depth, picking, adaptive quality |
| [03-procedural-generation.md](03-procedural-generation.md) | Hash/PRNG, noise, atmosphere, galaxy shape, visual mapping |
| [04-layout-visualization.md](04-layout-visualization.md) | Layout, graph layout, camera, effectiveness of 3D, animation |
| [05-web-delivery.md](05-web-delivery.md) | Load time, where the galaxy is computed, state, OG image, a11y, RUM |
| [06-architecture-ops.md](06-architecture-ops.md) | Monolith/monorepo, boundary, schema, testing, serverless |
| [07-verification.md](07-verification.md) | Independent cross-verification |

Conventions: **"Estimated impact"** = an estimate for GitGalaxy, not a measurement. **"Not verified"** = could not be checked against the original source.

---

## 1. Repository Architecture Summary

**The repo is currently empty** — no code, no `git init` yet. There is no real request flow, database, cache or bottleneck to measure. All analysis below is based on the spec (stack, directory structure, API, KPIs) and every "implementation location" is a **planned** file.

Architecture per the spec: pnpm + Turborepo monorepo; Next.js App Router on Vercel, with Route Handlers as the only backend; Three.js + React Three Fiber; Octokit; Upstash Redis; pipeline `username → cache → GitHub collector → normalize → procedural generation → render → share`.

Not present: message queue, search engine, vector DB, AI/ML, background jobs. The corresponding research items in the brief (retrieval, ranking, RAG) do not apply.

## 2. Current Problems

Because there is no code yet, these are design risks in the spec, not observed bugs.

| # | Problem | Origin in the spec |
|---|---|---|
| P1 | One PAT with 5,000 points/hour shared by every visitor; REST needs ~1,000+ calls for a user with 1,000 repos | Sections 5, 11 |
| P2 | Cache stampede when a hot key expires; GitHub errors → blank page | Section 5 |
| P3 | Bots scanning random usernames burn GitHub and Redis quota | Section 11 |
| P4 | 1,000+ `<mesh>` = 1,000+ draw calls, exceeding the R3F budget | KPI, section 13 |
| P5 | "The same repo always has the same shape" is unachievable with a `sin` hash in GLSL | Section 6 |
| P6 | The layout must be non-overlapping, deterministic, and must not jump when scrubbing the Time Machine | Sections 3, 11 |
| P7 | The 3D bundle blocks hydration; the "<1s" KPI does not say what is measured | Section 13 |
| P8 | `galaxy-engine/{shaders,renderers}` pulls Three.js into a package meant to be reused by the CLI/Action | Sections 7, 12 |
| P9 | Time Machine: GitHub has no historical state | Section 11 |
| P10 | The canvas has no content for screen readers and no fallback when WebGL fails | Section 11 |
| P11 | Excess structure for a one-person MVP: `packages/ui`, `docker-compose.yml`, Postgres, Turborepo | Sections 4, 7 |

## 3. Research Questions

1. How can one user's data be fetched with the fewest requests while surviving the rate limit?
2. Which multi-tier cache prevents stampedes and serves stale data when GitHub fails, within the free tier?
3. Which techniques hold 60 FPS with 1,000+ planets on WebGL; is WebGPU worth it?
4. Which hash gives bit-exact results between TypeScript and GLSL on every GPU?
5. Which layout is deterministic, non-overlapping and stable over time?
6. Is 3D actually effective for users; what is needed to compensate?
7. How should the page load so that LCP does not depend on the 3D chunk?
8. Which package boundaries make the engine reusable?
9. Which testing strategy suits a deterministic generator and a WebGL UI?

## 4. Search Methodology

- 6 independent agents, one problem group each; ≥3 candidates per problem.
- Every paper had to be checked against its source page: title, authors, year, venue, DOI, citation, code. Fields that could not be checked are marked "Not verified".
- Scored 0–100: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance improvement 15 · Compatibility 15 · Implementation complexity 10 · Maintenance cost 5. S 90–100, A 80–89, B 70–79, C <70. Only S/A are recommended.
- The scores are the agents' assessment against the rubric, not measurements.
- A seventh agent performed cross-verification: high-impact claims, DOIs via Crossref, contradictions between the reports.

## 5. Sources Used

- **Peer-reviewed:** PVLDB, NSDI, HotOS, ICSE, ASE, SANER, TSE, ICFP, InfoVis/TVCG, CHI, SIGGRAPH/TOG, JCGT, Journal of Graphics Tools, CGF.
- **Standards:** RFC 5861, RFC 9111, WCAG 2.2, GLSL ES 3.00, CSS Color 4.
- **Official docs:** docs.github.com, Vercel, Next.js, Upstash, three.js, R3F, drei, d3, MDN, web.dev.
- **Engineering:** AWS (backoff + jitter), Cloudflare and Stripe (rate limiting), GitHub Blog, DORA.
- **Source limitations:** Google Scholar was not accessible (citations come from Semantic Scholar/Crossref); the CORE portal returned 403 to most agents; the two three.js measurements are forum posts on a single desktop machine; there is no peer-reviewed mobile measurement.

## 6. Candidate Papers

The full list is in the "Candidate methods" and "References" sections of each file. The sources underpinning the S/A recommendations:

| Source | Venue, year | Used for |
|---|---|---|
| Vattani, Chierichetti, Lowenstein — Optimal Probabilistic Cache Stampede Prevention | PVLDB 2015 | XFetch |
| Brito, Mombach, Valente — Migrating to GraphQL: A Practical Assessment | SANER 2019 | GraphQL |
| RFC 5861 — HTTP Cache-Control Extensions for Stale Content | IETF 2010 | SWR, stale-if-error |
| Ghemawat et al. — Towards Modern Development of Cloud Applications | HotOS 2023 | Modular monolith |
| Gao, Bird, Barr — To Type or Not to Type | ICSE 2017 | TypeScript strict |
| Claessen, Hughes — QuickCheck | ICFP 2000 | Property-based testing |
| Romano et al. — flaky UI tests | ICSE 2021 | No pixel-diff |
| Jarzynski, Olano — Hash Functions for GPU Rendering | JCGT 2020 | `pcg3d` |
| McEwan et al. — Efficient computational noise in GLSL | J. Graphics Tools 2012 | Simplex noise |
| van Wijk, Nuij — Smooth and Efficient Zooming and Panning | InfoVis 2003 | Camera fly-to |
| Robertson et al. — Effectiveness of Animation in Trend Visualization | TVCG 2008 | Time Machine |
| Wettel, Lanza, Robbes — Software Systems as Cities: A Controlled Experiment | ICSE 2011 | 3D metaphor |
| Cockburn, McKenzie — 2D vs 3D spatial memory | CHI 2002 | 2.5D + fallback |
| Vogel — A better way to construct the sunflower head | Math. Biosciences 1979 | Layout |

## 7. Paper Verification

An independent agent re-checked the work; details are in [07-verification.md](07-verification.md).

**Results**

- **12 groups of high-impact claims:** no claim is wrong against its original source. Confirmed: XFetch (PVLDB 2015), SANER 2019, HotOS '23, Gao ICSE '17, `pcg3d` (JCGT 2020), `stegu/webgl-noise`, van Wijk & Nuij and `d3.interpolateZoom`, Vercel support for `s-maxage`/SWR/`stale-if-error`, `runtime = 'edge'` deprecated, GitHub locking down the stargazer list and providing the `stargazers/history` endpoint, `reversedDepthBuffer`, `frameloop="demand"`, `PerformanceMonitor`.
- **DOIs:** all 124 DOIs were checked via Crossref, 0 dead DOIs. 1 wrong DOI (Clark 1976 in file 02, already corrected to `10.1145/360349.360354`). 5 year offsets between conference year and print year (04 ref #5, #9, #14, #15; 06 ref #8) — not yet fixed in the sub-files.

**Accompanying notes**

- A 304 from GitHub is exempt from the rate limit only when the request carries a valid `Authorization`.
- The `stargazers/history` path appears only in the REST docs; the GitHub blog post does not give it.

**Not verified**

- **CORE rank: all of it.** The CORE portal returned 403 to the verification agent and to group 04. The ranks recorded in files 01, 02, 03, 05, 06 could not be reproduced, and those files do not agree on the dataset (CORE2023 or ICORE2026). Treat every CORE rank in this document set as unverified.
- **Citation counts:** from Semantic Scholar/Crossref only, not re-checked; no Google Scholar.
- **Wettel et al. +24% / −12%:** seen only on the authors' project page, the PDF returns 403.
- **The two three.js forum measurements** (10k instances; WebGPU versus WebGL): content not re-checked.
- **Whether `WebGPURenderer` requires TSL instead of GLSL;** the "≥ r179" milestone of `reversedDepthBuffer`.
- **Figures outside the 12 groups above:** NSDI '13, AWS jitter, Cloudflare 0.003%, Romano ICSE '21, the free-tier limits of Upstash and Vercel Hobby.

**Design flaw found by the verification agent:** group 04's layout formula derives the radius from stars, so positions change when stars change — contrary to the claim "an old planet never moves". Section 12 (Top 4) uses the corrected formula.

## 8. Comparison Matrix

The full matrix (Method | Paper | Venue | Year | CORE | Citations | Gain | Latency | Complexity | Production ready) is in section 2 of each file. The table below gives only the main decisions and the rejected options.

| Problem | Chosen | Rejected (tier) |
|---|---|---|
| P1 Data fetching | GraphQL 1 query/100 repos | REST + N `/languages` calls; Octokit throttling plugin (C) |
| P2 Cache | CDN SWR + Redis XFetch + stale fallback | Hedged requests (C); full circuit breaker (C); queue/Postgres (C) |
| P3 Abuse | Sliding window per IP, on cache miss only | Token bucket (deferred) |
| P4 Draw calls | `InstancedMesh` + `Points` + merged lines | `BatchedMesh`, GPU-driven, occlusion culling, BVH (B/C) |
| P4 API | WebGL2 | WebGPU (B) |
| P4 Depth | dynamic near/far + reversed-Z | `logarithmicDepthBuffer` (B) |
| P4 Picking | Analytic ray–sphere | GPU color picking, `three-mesh-bvh` (B) |
| P5 Hash | integer `pcg3d` | `fract(sin())`, mulberry32, sfc32, Philox (B/C) |
| P5 Noise | Simplex 3D + fBm by LOD | Worley, Gabor, wavelet, domain warping (B/C) |
| P5 Atmosphere | Fresnel rim | O'Neil, Bruneton–Neyret, Hillaire (B/C) |
| P6 Layout | Append-only Vogel spiral | Bridson for planets (B), dynamic circle packing, force-directed within a single galaxy |
| P7 Page load | Static shell + lazy canvas + DOM mirror | Web Worker layout, binary payload (C) |
| P7 OG image | `next/og` | Headless Chromium (C) |
| P8 Architecture | Modular monolith, pure engine core | Microservices, `packages/ui`, Turborepo (B) |
| Test | Unit + property-based + smoke E2E | WebGL pixel-diff (C), mutation testing (B, deferred) |

## 9. Ranking

S/A only. Scores assigned by the agents against the rubric.

| Rank | Method | Score | Tier | File |
|---|---|---|---|---|
| 1 | GPU instancing | 93 | S | 02 |
| 2 | Stay on WebGL2 | 91 | S | 02 |
| 3 | Modular monolith, one deployable | 90 | S | 06 |
| 3 | `pcg3d` shared by TS and GLSL | 90 | S | 03 |
| 5 | CDN cache for JSON (SWR, stale-if-error, Brotli) | 87–89 | A | 01, 05 |
| 6 | `frameloop="demand"` + DPR by frame time | 87–88 | A | 02 |
| 7 | van Wijk & Nuij camera fly-to | 87 | A | 04 |
| 7 | CI on every PR, trunk-based | 87 | A | 06 |
| 7 | Analytic ray–sphere picking | 87 | A | 02 |
| 10 | GraphQL 1 query/page | 86 | A | 01 |
| 10 | XFetch in Redis | 86 | A | 01 |
| 10 | Append-only Vogel spiral | 86 | A | 04 |
| 10 | Time Machine: scrubber + staged + static chart | 86 | A | 04 |
| 10 | dynamic near/far | 86 | A | 02 |
| 15 | Static shell + lazy canvas | 85 | A | 05 |
| 15 | TypeScript strict + Zod at the trust boundary | 85 | A | 06 |
| 15 | Node.js runtime | 85 | A | 06 |
| 15 | Simplex 3D + fBm by LOD | 84–85 | A | 03 |
| 15 | Fresnel rim + wrapped diffuse | 85 | A | 03 |
| 20 | DOM mirror | 84 | A | 05 |
| 20 | 2.5D + 2D fallback + search | 84 | A | 04 |
| 20 | Test pyramid, E2E smoke only | 84 | A | 06 |
| 20 | Property-based testing | 84 | A | 06 |
| 24 | Stale fallback | 83 | A | 01 |
| 24 | Sliding window rate limit | 83 | A | 01 |
| 24 | Functional core / imperative shell | 83 | A | 06 |
| 24 | Transient state (Zustand `getState` in `useFrame`) | 83 | A | 05 |
| 24 | OG image with `next/og` | 83 | A | 05 |
| 29 | `prefers-reduced-motion` + Pause | 82 | A | 05 |
| 29 | Token protection + abuse prevention | 82 | A | 06 |
| 31 | `schemaVersion` in the cache key | 81 | A | 06 |
| 31 | Two-tier Time Machine data | 81 | A | 01 |
| 31 | pnpm workspace monorepo | 81 | A | 06 |
| 31 | Server normalize, pure seeded layout | 81 | A | 05 |
| 35 | Full-jitter backoff + gate on rate-limit reset | 80 | A | 01 |
| 35 | RUM | 80 | A | 05 |
| 35 | Log size + OKLCH colour + Okabe–Ito | 80–84 | A | 03 |

## 10. Recommended Methods — decisions where the reports contradict each other

| Contradiction | Decision | Reason |
|---|---|---|
| 03: log-spiral by repo ID · 04: Vogel in creation order | **Append-only Vogel** for planets; log-spiral only for the decorative starfield | Position encodes `created_at` (03 itself notes that random position wastes the most accurate channel); the same coordinates serve the 2D fallback and the OG image; old planets do not move |
| 02, 03: shaders/renderers in `galaxy-engine` · 06: move them out to `apps/web` | **`apps/web/scene/`** | The engine must not depend on Three.js if it is to be used by the CLI/Action |
| 04: GSAP tween · 05: drop GSAP | **Drop GSAP**; run the van Wijk interpolator in `useFrame` | One dependency fewer; R3F recommends animating in the frame loop |
| 03: `pcg3d` · 04: `prng.ts` · 05: seed from the username | **`pcg3d`**, galaxy seed from the **user ID** | One algorithm; the login can change, the ID cannot |
| 01: `s-maxage=300` · 05: `s-maxage=3600` | **300** at first | The Redis behind it already has a 1-hour soft TTL; both figures are Estimated, tune by benchmark |
| 05: enable Cache Components · interaction with a manual `Cache-Control` not verified | **Not enabled** in the MVP | The CDN header on the Route Handler is the main cache and is sufficient |
| Spec: Turborepo · 06: tier B | **pnpm workspace only** | The rule is to accept S/A only; add it when CI > ~5 minutes (Estimated) |

## 11. Repository Mapping

Proposed MVP structure (differs from the spec where marked):

```
gitgalaxy/
├── apps/web/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── galaxy/[username]/page.tsx        # Server Component + GalaxyOutline
│   │   └── api/
│   │       ├── _lib/{cache-headers,rate-limit,redis-cache}.ts
│   │       ├── galaxy/[username]/route.ts
│   │       ├── og/[username]/route.tsx
│   │       ├── rum/route.ts
│   │       └── health/route.ts
│   ├── scene/                                 # DIFFERS FROM SPEC: from galaxy-engine/{renderers,shaders}
│   │   ├── PlanetInstances.tsx  MoonInstances.tsx  Starfield.tsx  OrbitLines.tsx  HeroPlanet.tsx
│   │   └── shaders/{planet.vert,planet.frag,atmosphere.frag}.glsl, lib/{hash,snoise3,fbm}.glsl
│   ├── components/{GalaxyCanvasLazy,GalaxyCanvas,CameraRig,GalaxyOutline,GalaxyMap2D,TimeMachine,WebVitals}.tsx
│   ├── stores/{galaxyStore,qualityStore}.ts
│   ├── hooks/{useReducedMotion,useFrameStats}.ts
│   └── e2e/galaxy.spec.ts
├── packages/
│   ├── galaxy-schema/      # Zod schema, SCHEMA_VERSION, GENERATOR_VERSION, language-colors.json
│   ├── galaxy-engine/      # pure: dependencies = [galaxy-schema]
│   │   ├── generators/{seed,planet,mapping,galaxy,timeline}.ts
│   │   ├── algorithms/{layout,raySphere,links}.ts
│   │   └── physics/cameraPath.ts
│   └── github-sdk/         # client.ts, queries.ts, repositories.ts, contributions.ts, cache.ts (interface)
├── docs/  .github/workflows/ci.yml  pnpm-workspace.yaml
└── GOAL.md  lessons.md  HANDOFF.md
```

Cut or deferred relative to the spec: `packages/ui`, `docker-compose.yml`, root-level `tests/`, `turbo.json`, Postgres, `/api/compare`, `/api/explore`, `/api/timeline` (Phase 2+).

| Method | File · function |
|---|---|
| CDN cache | `api/_lib/cache-headers.ts: cacheControl(kind)`; `api/galaxy/[username]/route.ts: GET()` |
| XFetch + stale | `github-sdk/cache.ts: getOrRevalidate(key, loader, {softTtl, hardTtl, beta})`, `shouldRefreshEarly()`; Upstash adapter in `api/_lib/redis-cache.ts` |
| GraphQL | `github-sdk/repositories.ts: fetchUserGalaxy(username, {maxRepos})`, `paginateRepositories()`; `queries.ts` |
| Timeout, backoff, gate | `github-sdk/client.ts: githubFetch()`, `backoffDelay()`, `readRateLimit()` |
| Rate limit | `api/_lib/rate-limit.ts: enforceRateLimit(request, bucket)` |
| Schema + version | `galaxy-schema`: `Galaxy`, `Planet`, `Moon`, `Connection`, `SCHEMA_VERSION`; cache key `gg:v{n}:galaxy:{login}` |
| Hash | `galaxy-engine/generators/seed.ts: pcg3d()`, `seedFromRepoId()`, `rand01(seed, channel)`; `scene/shaders/lib/hash.glsl` |
| Layout | `galaxy-engine/algorithms/layout.ts: layoutGalaxy(repos, seed)` |
| Mapping | `galaxy-engine/generators/mapping.ts: planetRadius()`, `planetEmissive()`, `languageColor()` |
| Instancing | `scene/PlanetInstances.tsx`, `MoonInstances.tsx`, `Starfield.tsx`, `OrbitLines.tsx` |
| Picking | `galaxy-engine/algorithms/raySphere.ts`; `raycast` override in `PlanetInstances.tsx` |
| Adaptive quality | `components/GalaxyCanvas.tsx`; `stores/qualityStore.ts` |
| Depth | `components/CameraRig.tsx` (near/far), `GalaxyCanvas.tsx` (`reversedDepthBuffer`) |
| Camera | `galaxy-engine/physics/cameraPath.ts: flyToPath(from, to)` |
| Lazy canvas | `components/GalaxyCanvasLazy.tsx`: `dynamic(() => import('./GalaxyCanvas'), { ssr: false })` |
| DOM mirror | `components/GalaxyOutline.tsx` |
| OG image | `api/og/[username]/route.tsx` |
| RUM | `components/WebVitals.tsx`, `hooks/useFrameStats.ts`, `api/rum/route.ts` |

## 12. Implementation Design — TOP 5 (80% of the improvement, 20% of the effort)

> If this were a production system serving heavy traffic, which changes would deliver 80% of the improvement for 20% of the effort?

Under heavy traffic, the first hard limit is the 5,000 points/hour of a single PAT, followed by draw calls on the client. The five changes below address those two limits and lock in the decisions that are hard to change later.

### 1 — Two-tier cache: CDN (SWR) + Redis (XFetch, stale fallback) · Priority P0

- **Problem:** P1, P2. If every view hits GitHub, the quota runs out at a few thousand views/hour.
- **Research evidence:** RFC 5861 defines `stale-while-revalidate` and `stale-if-error`. XFetch (PVLDB 2015) on the Goodreads trace: no stampede larger than 8, with no need to tune by request rate.
- **Implementation location:** `api/galaxy/[username]/route.ts`, `api/_lib/cache-headers.ts`, `github-sdk/cache.ts`.
- **Strategy:**
  1. 200: `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800`. 404: `s-maxage=300`. 5xx/429: `no-store`.
  2. Username to lowercase (308 redirect); the route does not read cookies.
  3. Redis stores `{value, delta, softExpiry}`, physical TTL 7 days. Return immediately if `now − delta·β·ln(rand()) < softExpiry`; otherwise return the old value and refresh in `after()`.
  4. Loader fails while an old value still exists → return `{stale: true}` + header `X-GitGalaxy-Stale: 1`.
  5. The cache key contains `SCHEMA_VERSION`; cache reads go through `safeParse`, and a failure is treated as a miss.
- **Expected improvement:** most repeat requests touch neither the function, Redis nor GitHub — Estimated impact. Every TTL is Estimated.
- **Risk:** data is stale by at most `s-maxage + SWR`; the CDN caches per region, so sparse traffic still MISSes; bumping `SCHEMA_VERSION` cools the entire cache.

### 2 — GraphQL one query per 100 repos + fault-tolerant client + rate limit · Priority P0

- **Problem:** P1, P3.
- **Research evidence:** SANER 2019: GraphQL reduces the number of fields by 94% and the number of bytes by 99% (median) compared with REST. AWS: backoff with jitter cuts the number of calls by more than half. GitHub docs: wait according to `retry-after` / `x-ratelimit-reset`.
- **Implementation location:** `github-sdk/{queries,repositories,client}.ts`, `api/_lib/rate-limit.ts`.
- **Strategy:**
  1. One query `user{ repositories(first:100, after:$cursor, ownerAffiliations:[OWNER], privacy:PUBLIC){…languages(first:5)} }`, paginated sequentially, stopping at `maxRepos = 1000`.
  2. `AbortSignal.timeout(8000)`; at most 2 retries, network/5xx errors only, full jitter, at a single layer.
  3. 403/429: write `gh:blocked_until` to Redis; every instance reads this key before calling GitHub, and takes the stale branch while it is still in effect.
  4. `Ratelimit.slidingWindow(30, '60 s')` per IP, on the cache-miss path only; run log-only for 1 week before blocking.
  5. The username is validated by schema before any call; the token is a read-only fine-grained PAT, in server env only.
- **Expected improvement:** ~10 round trips instead of ~1,000+ for a user with 1,000 repos — Estimated impact, inferred from the API structure.
- **Risk:** a heavy query can hit GitHub's 10s timeout (lower `first` to 50); shared IPs get blocked by mistake; the number of Upstash commands per check is not verified.

### 3 — Instancing + WebGL2 + adaptive quality · Priority P0

- **Problem:** P4.
- **Research evidence:** GPU Gems 2 ch.3; three.js and R3F docs. Two forum measurements (one desktop machine): 10k instances still at 60 FPS; `WebGPURenderer` costs 9.7 ms CPU versus 4.5 ms and a first frame of 167 ms versus 32 ms on a 4,000-mesh scene. There is no mobile measurement.
- **Implementation location:** `apps/web/scene/*`, `components/GalaxyCanvas.tsx`, `stores/qualityStore.ts`.
- **Strategy:**
  1. One `InstancedMesh` for planets, one for moons (at most 8 moons/planet), one `Points` for the starfield, one `LineSegments` for orbits.
  2. Per-planet data via `InstancedBufferAttribute` (`aColor`, `aSeed`, `aFlags`); the radius lives in the instance matrix.
  3. One `useFrame` writing straight into a `Float32Array`; no `new` and no `setState` in the frame loop.
  4. `<PerformanceMonitor>` adjusts `dpr` within `[1, 2]` (mobile `[0.75, 1.5]`); `onFallback` → 2D map.
  5. `frameloop="demand"` when orbits are off, the tab is hidden or `prefers-reduced-motion` is set.
  6. Picking: override `raycast` with an analytic ray–sphere test.
  7. `near = max(0.01, d·0.01)`, `far = d + 2·galaxyRadius`; enable `reversedDepthBuffer`.
- **Expected improvement:** fewer than 10 draw calls instead of more than 1,000 — Estimated impact.
- **Risk:** every planet shares one material; reversed depth on WebGL is still new and must be tested on Safari iOS and Android; the GLSL may have to be ported if WebGPU is adopted later.

### 4 — Pure, deterministic engine core: `pcg3d` + append-only Vogel + versioned schema · Priority P0

- **Problem:** P5, P6, P8. This is the hardest decision to change: shared links depend on the generator's output.
- **Research evidence:** Jarzynski & Olano (JCGT 2020): `pcg3d` lies on the quality/speed Pareto frontier; GLSL ES 3.00 guarantees 32-bit `uint` wrap. Parnas 1972 and the architecture-smell studies on unstable interfaces. HotOS '23: most of the catastrophic failures cited are due to cross-version interaction.
- **Implementation location:** `packages/galaxy-engine`, `packages/galaxy-schema`.
- **Strategy:**
  1. `galaxy-engine` depends only on `galaxy-schema`. `react`, `three`, `fetch`, `Date.now`, `Math.random` are forbidden. One test asserts the `dependencies` list.
  2. `pcg3d` is the same algorithm in TS (`Math.imul`, `>>> 0`) and GLSL. Seed = two u32 from the repo ID. Each parameter has a fixed `channel`, never renumbered.
  3. Discrete decisions (planet type, number of moons, ring) are computed on the CPU; the shader only does noise.
  4. Layout: sort by `(created_at, id)`; `r_n = c·√(n + ½)`, `θ_n = n·2.39996323 + θ_0(seed)`, with a fixed `c` derived from `Rmax`. Position depends only on the index `n`, **not on stars**. This is this report's correction: group 04's original formula (`A_n` accumulated by radius) makes planets move when stars change.
  5. `GENERATOR_VERSION` and `SCHEMA_VERSION` in the schema; golden fixtures lock the output.
  6. Property tests: determinism, finite coordinates, no overlap, number of planets = number of repos.
- **Expected improvement:** the engine runs in Node, the CLI, the Action and the OG route without modification; tests need no GPU — Estimated impact.
- **Risk:** cell spacing fixed by `Rmax` makes the galaxy sparse around small planets; the value of `c` has not been computed or tried and must be chosen with a "number of overlapping pairs = 0" test and tuned by eye. GPU drivers may deviate from the spec. A deleted repo moves every planet after it back one cell (or leaves an empty cell if the list of IDs already seen can be stored).

### 5 — Static shell + lazily loaded canvas + DOM mirror · Priority P1

- **Problem:** P7, P10.
- **Research evidence:** Next.js docs on lazy loading; WCAG 2.2 SC 1.1.1, 2.1.1, 2.2.2 (Level A); MDN: canvas is not exposed to accessibility tools. There is no controlled measurement on the Next.js + R3F stack.
- **Implementation location:** `app/galaxy/[username]/page.tsx`, `components/{GalaxyCanvasLazy,GalaxyCanvas,GalaxyOutline,GalaxyMap2D}.tsx`.
- **Strategy:**
  1. Only `GalaxyCanvas.tsx` and `apps/web/scene/` may import `three`; the `no-restricted-imports` lint rule enforces that.
  2. `GalaxyCanvasLazy` is the only Client Component that calls `dynamic(..., { ssr: false })`, with a full-viewport placeholder.
  3. `GalaxyOutline` renders on the server: `<h1>`, a summary, a `<ul>` of repos by language, one `<button>` per repo; clicking flies the camera there.
  4. `<canvas aria-hidden>`; an `aria-live` region announces the selected planet; the Pause button is always visible.
  5. `GalaxyMap2D` (SVG from `layoutGalaxy`) is the fallback when WebGL is unavailable and is the body of the OG image.
- **Expected improvement:** LCP is text in the HTML, independent of the 3D chunk — Estimated impact.
- **Risk:** 1,000 repos = 1,000 DOM buttons (show the top N + "Show all"); one extra request for the canvas chunk.

## 13. Migration Plan

Greenfield, so there is no data migration. Build order so that each step runs independently:

1. `galaxy-schema` → `galaxy-engine` (pure, tested with Vitest, no browser needed yet).
2. `github-sdk` with fixtures; then the Route Handler + cache.
3. `apps/web` shell + `GalaxyOutline` + `GalaxyMap2D` (already usable, no 3D yet).
4. Instanced `scene/` + camera.
5. OG image, RUM, CI budget.

Two things must be locked before going public because changing them later breaks shared links: `GENERATOR_VERSION` (the `pcg3d` channel order, the layout formula) and the shape of `SceneDescription`.

## 14. Benchmark Plan

There is no baseline yet because there is no code. The baseline is the naive version built in the same harness.

**The "cached load < 1s" KPI is split into:** LCP, time-to-first-planet (`performance.mark` on the first frame with instances), INP, CLS, frame time p50/p95/p99.

| Area | Baseline | Variant | Measure |
|---|---|---|---|
| Data | REST, no cache | A: GraphQL · B: + Redis TTL · C: + XFetch + CDN SWR | GitHub calls/galaxy, `x-ratelimit-used`, TTFB p50/p95/p99 split by HIT/MISS/STALE, `x-vercel-cache: HIT` ratio, Redis commands/day, number of concurrent recomputes on expiry |
| Render | 1 `<mesh>`/planet | A: `InstancedMesh` · B: + adaptive DPR · C: orbits in the vertex shader | FPS, frame time p50/p95/p99, draw calls, JS heap, GPU memory, time-to-first-frame; 100/1.000/5.000 planets; desktop and mid-range mobile |
| Layout | — | Append-only Vogel | Time for 100/1.000/5.000 (desktop, 4x CPU throttle); number of overlapping pairs = 0; displacement of old planets = 0 |
| Determinism | — | `pcg3d` TS versus GLSL | Golden vectors on Chrome/Firefox/Safari, desktop and mobile |
| Shader | Flat colour | 2 and 4–5 octaves | ms/frame by number of octaves |
| Load | Static `three` import | Lazy canvas | Route JS gzip, LCP, TBT, CLS (Lighthouse, median of 5 runs) |
| OG | — | `next/og` | Generation time p50/p95/p99 with 10/100/1.000 repos |
| Ops | — | — | Cold start p50/p95/p99, Active CPU-hours/month, CI duration, flaky rate |

Upgrade thresholds fixed in advance: layout > 50 ms at 4x throttle → Web Worker; matrix update > 1 ms at 5,000 planets on mobile → orbits in the vertex shader; CI > ~5 minutes → Turborepo; a measurable cold stampede → enable the lock.

## 15. Risk Analysis

| Risk | Level | Mitigation |
|---|---|---|
| One shared PAT, quota exhausted when going viral | High | Top 1 + Top 2; serve stale only when quota is low; Phase 4: GitHub App/OAuth per visitor |
| Free tier: Upstash 500K commands/month, Vercel Hobby 4 CPU-hours | Medium | Rate limit on cache miss only; RUM sampled at 10–25%; long OG cache |
| Vercel Hobby's non-commercial terms | Not verified | Read the terms before going public |
| No mobile measurements | Medium | Week-2 benchmark on real devices; the 2D fallback is already available |
| Changing the generator breaks shared links | High | `GENERATOR_VERSION` + golden fixtures |
| GitHub's star history API changes | Medium | Time Machine tier 1 uses only `createdAt`, labelled `simulated` |
| Evidence on 3D is mixed (3D can reduce spatial memory) | Medium | 2.5D, search, DOM mirror, 2D map |
| The scores are the agents' subjective assessment | — | Used for ordering, not for proof |

## 16. Implementation Priority

| Phase | Days | Content |
|---|---|---|
| **1 — Quick Wins** | 1–10 | pnpm workspace + CI; `galaxy-schema` (Zod, version); `pcg3d` + golden test; `layoutGalaxy`; GraphQL + `githubFetch`; CDN header + `getOrRevalidate` (XFetch + stale); log-only rate limit; Node runtime; JSON logs + `/api/health` |
| **2 — Architecture** | 11–20 | Instanced scene, picking, depth, adaptive DPR; static shell + lazy canvas + `GalaxyOutline` + `GalaxyMap2D`; van Wijk camera; simplex + Fresnel; colour mapping; `prefers-reduced-motion` |
| **3 — Advanced** | 21–30 | OG image; RUM + CI byte budget; Time Machine tier 1 (scrubber, staged); property tests; cold-miss lock if measurements show it is needed; benchmark on real mobile devices |
| **4 — Experimental** | After v0.1.0 | Star history tier 2; Galaxy Comparison; `d3-force-3d` for GitHub Universe; WebGPU; Postgres/queue per the trigger conditions; CLI/Action/embed; mutation testing |

## 17. Recommended Target Architecture

### Component diagram

```mermaid
flowchart TB
  subgraph Browser
    Shell[Server-rendered shell + GalaxyOutline]
    Lazy[GalaxyCanvasLazy]
    Canvas[GalaxyCanvas: R3F + scene/]
    Store[Zustand: galaxyStore, qualityStore]
    RUM[WebVitals + useFrameStats]
    Shell --> Lazy --> Canvas
    Canvas <--> Store
    Shell <--> Store
  end

  subgraph Vercel
    CDN[Vercel CDN: s-maxage, SWR, stale-if-error]
    subgraph NextJS[Next.js — one deployable, Node runtime]
      Page[app/galaxy/username/page.tsx]
      API[api/galaxy · api/og · api/rum · api/health]
      Lib[_lib: cache-headers, rate-limit, redis-cache]
    end
  end

  subgraph Packages[packages — pure TypeScript]
    Schema[galaxy-schema: Zod, SCHEMA_VERSION]
    Engine[galaxy-engine: seed, layout, mapping, cameraPath]
    SDK[github-sdk: GraphQL, githubFetch, getOrRevalidate]
  end

  Redis[(Upstash Redis)]
  GH[GitHub GraphQL API]

  Browser --> CDN --> NextJS
  API --> Lib --> Redis
  API --> SDK --> GH
  SDK --> Schema
  Engine --> Schema
  Canvas --> Engine
  API --> Engine
  RUM --> API
```

### Request flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Vercel CDN
  participant R as Route Handler
  participant K as Redis
  participant G as GitHub
  B->>C: GET /api/galaxy/:username
  alt CDN HIT or STALE
    C-->>B: JSON (STALE: background revalidate)
  else MISS
    C->>R: forward
    R->>R: validate username
    R->>K: GET gg:v{n}:galaxy:{login}
    alt fresh
      K-->>R: value
    else XFetch fires or past soft TTL
      K-->>R: old value
      R-->>C: return old value
      R->>G: refresh in after()
    else cold miss
      R->>K: rate limit per IP
      R->>G: GraphQL, timeout 8s, backoff + jitter
      alt GitHub error or blocked
        R-->>C: stale if available, otherwise 5xx no-store
      else OK
        R->>K: SET {value, delta, softExpiry}
      end
    end
    R-->>C: JSON + Cache-Control
    C-->>B: JSON
  end
```

### Data flow

`GitHub GraphQL → Zod validate → normalize (Galaxy, Planet, Moon) → compact JSON, no coordinates → cache → client → layoutGalaxy(repos, seed) → Float32Array → instanceMatrix → GPU`

The same `layoutGalaxy` serves the 3D scene, `GalaxyMap2D` and the OG image.

| Item | Design |
|---|---|
| Storage | No database. Redis is the only durable store; every key has a TTL and a version. Postgres only when the trigger conditions in 06 R10 are met |
| Cache | Three tiers: CDN (SWR, stale-if-error, negative 404) → Redis (XFetch, soft/hard TTL) → TanStack Query on the client |
| Queue | None. `after()` for post-response work; a GitHub Actions cron if periodic refresh is needed |
| Search | Client-side filtering over the already-loaded repo list |
| AI layer | None |
| Observability | One JSON log line per request (`route`, `status`, `durationMs`, `cacheHit`, `cold`, `ghRemaining`); `/api/health`; RUM sampled into Redis `HINCRBY`. OpenTelemetry deferred |
| Scaling | Horizontal: the CDN absorbs reads. Hard limit: the quota of one PAT → Phase 4 uses a GitHub App or OAuth per visitor. Client: raise the planet count with orbits in the vertex shader, then LOD |

## 18. References

The full records (Title, Authors, Year, Venue, CORE, Citations, DOI, URL, GitHub, Benchmark, Key contribution) are in the "References" section of each file 01–06. This report does not copy them to avoid discrepancies introduced by copying; section 6 lists the main sources.
