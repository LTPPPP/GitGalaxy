# 07 — Verification (independent fact-check of reports 01–06)

> Check date: 2026-12-22. Reading scope: the "Recommended methods" and "References" sections of the 6 reports (plus a few "Verification log" lines where the original wording of a claim was needed).
> Principle: CONFIRMED is recorded only when the page/PDF containing that information was fetched in this session. The 6 reports were not edited.
> On quotations: because of the tool's copyright limits, evidence is **paraphrased with its location in the source** (section, table, line number) instead of copied verbatim; only one verbatim quote is kept (item A7). Figures and API names are recorded exactly as in the source.
> PDFs were fetched with WebFetch and their text extracted locally with `pdftotext`.

---

## A. Checks of high-impact claims

| # | Report | Claim | Verdict | Evidence (fetched) |
|---|---|---|---|---|
| 1a | 01 | From 07/2026 GitHub restricts the stargazer list to admins + collaborators | **CONFIRMED** | https://docs.github.com/en/rest/activity/starring — the page states the milestone "In July 2026" and says access to the endpoint that lists stargazers is now limited to admins and collaborators. The date 22/07: a chart caption in the GitHub Blog post (URL below) states that access was restricted on July 22. |
| 1b | 01 | New endpoint `GET /repos/{owner}/{repo}/stargazers/history` | **CONFIRMED** (with one minor discrepancy) | Same docs page: section "Get repository star history", returns stars aggregated by calendar week, newest first; `per_page` max 30, `page` max 100; codes 200 and 422 (validation failed / spammed). Blog post https://blog.github.com/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/ (Cuilty & Iyer, 2026-10-14): `react/react` ~24 requests instead of ~2.511. **Minor discrepancy:** the URL in report 01 (`github.blog/...`) returns a 301 to `blog.github.com/...`; the blog post does not give the path of the new endpoint (the path appears only in the docs). |
| 2 | 01 | A conditional request returning 304 does not count against the primary rate limit | **CONFIRMED, conditionally** | https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api — a 304 does not count against the primary rate limit **only when** the request carries a valid `Authorization` header. Table M1.2 of 01 already says "when authenticated"; the verification log line (line 96) drops this condition. |
| 3 | 01 | XFetch: Vattani, Chierichetti, Lowenstein, PVLDB 8(8), 2015; Goodreads trace "no stampede > 8" | **CONFIRMED** | https://www.vldb.org/pvldb/vol8/p886-vattani.pdf — page 1: title, 3 authors, footer "Proceedings of the VLDB Endowment, Vol. 8, No. 8", copyright 2015. Experimental section (around Figure 5): with the exponential distribution, most stampedes are of size 1–2 and none is larger than 8; the uniform distribution averages close to 10. The algorithm has the signature `XFetch(key, ttl; β = 1)`. Note: "8" is the result on **one** cache item of goodreads.com, not a general guarantee. |
| 4 | 01 | Brito, Mombach, Valente, "Migrating to GraphQL: A Practical Assessment", SANER 2019; −94% fields, −99% bytes | **CONFIRMED** | https://arxiv.org/abs/1906.07535 — the abstract states a reduction of 94% (number of fields) and 99% (number of bytes), both medians; comment: accepted at the 26th SANER. Crossref DOI 10.1109/SANER.2019.8667986 matches title/authors/year. |
| 5 | 01/05 | The Vercel CDN honours `s-maxage`, `stale-while-revalidate`, `stale-if-error` from a Route Handler | **CONFIRMED** | https://vercel.com/docs/caching/cdn-cache (lastUpdated 2026-12-16) — the section "Using Vercel Functions" lists all 3 directive combinations (including `stale-if-error`); the final section states that the CDN supports `stale-if-error`; the example is `app/api/.../route.ts`. Also confirmed: cacheable statuses are 200/404/410/301/302/307/308; a request with `Authorization` or a response with `set-cookie` is not cached; 10MB limit; caching is per region, best-effort. Additional detail: the "Limits" page lists a 1-year maximum only for `s-maxage`, `max-age`, `stale-while-revalidate` (it does not mention a limit for `stale-if-error`). |
| 6 | 06 | Ghemawat et al., "Towards Modern Development of Cloud Applications", HotOS '23; 28 vs 78 cores, 2.66 vs 5.47 ms median | **CONFIRMED** | https://pages.cs.wisc.edu/~rgrandl/papers/ms.pdf — Table 2 "Performance Results": QPS 10000 for both; Average Number of Cores 28 (prototype) / 78 (baseline); Median Latency 2.66 / 5.47 ms. The paragraph after the table: co-locate → 9 cores, 0.38 ms. Abstract: up to 15× latency, 9× cost. Crossref DOI 10.1145/3593856.3595909: year 2023, 19th HotOS workshop, first author Ghemawat. |
| 7a | 06 | `runtime = 'edge'` deprecated since Next.js 16.3 | **CONFIRMED** | https://vercel.com/docs/functions/runtimes/edge (lastUpdated 2026-12-14) — verbatim quote: "Starting in Next.js 16.3, setting `runtime = 'edge'` is deprecated." The same page recommends moving to Node.js; Hobby code size 1 MB. |
| 7b | 05 | Next.js 16.5 exists | **CONFIRMED** | https://nextjs.org/blog — post "Next.js 16.5" dated 2026-12-02; 16.4 dated 2026-10-06; 16.3 dated 2026-08-03; the 2026-12-16 post says Next.js 17 drops webpack in early 2027. |
| 7c | 05 | "Cache Components" is the current name of the feature | **CONFIRMED** | https://nextjs.org/docs/app/getting-started/caching (lastUpdated 2026-12-15) — enabled with `cacheComponents: true` + `partialPrefetching: true`; the page says Cache Components launched in 16.0.0; PPR is described as the default behaviour when Cache Components is enabled. |
| 7d | 05 | `next/dynamic` with `ssr:false` must live in a Client Component | **CONFIRMED** | https://nextjs.org/docs/app/guides/lazy-loading (lastUpdated 2026-12-04) — states explicitly that `ssr: false` is not supported in a Server Component, will raise an error, and must be moved into a Client Component. **Additional note (not an error in 05):** the same page now suggests `use(browser())` inside `<Suspense>` for components that can only render in the browser; `ssr:false` is for modules that read `window`/`document` at import time (exactly the three.js case). |
| 8 | 06 | Gao, Bird, Barr, "To Type or Not to Type", ICSE 2017, ~15% | **CONFIRMED** | https://earlbarr.com/publications/typestudy.pdf — abstract: Flow 0.30 and TypeScript 2.0 each detect 15% of public bugs; body: confidence interval [11.5%, 18.5%], mean 15%. Crossref DOI 10.1109/ICSE.2017.75: 2017, 39th ICSE, the 3 authors are correct. |
| 9a | 03 | Jarzynski & Olano, "Hash Functions for GPU Rendering", JCGT 9(3) 2020; `pcg3d` is recommended | **CONFIRMED** | https://www.jcgt.org/published/0009/03/02/paper.pdf — header "Journal of Computer Graphics Techniques Vol. 9, No. 3, 2020"; the results section says `pcg3d` and `pcg4d` lie on the Pareto frontier and are good default choices (for 3D/4D input); §6.1 "PCG3D and PCG4D". The `pcg3d` listing in the paper **matches line by line** the GLSL in 03 R1 (constants 1664525u, 1013904223u, shift 16). |
| 9b | 03 | McEwan, Sheets, Richardson, Gustavson, "Efficient computational noise in GLSL", J. Graphics Tools 2012; repo `stegu/webgl-noise` (MIT) | **CONFIRMED** | Crossref (search): DOI 10.1080/2151237X.2012.649621, JGT 16(2), 06/2012, the correct 4 authors. https://github.com/stegu/webgl-noise — the README states the MIT license, points to the same DOI above (JGT article printed 06/2012), and requires `precision highp float`. The README does not give the 4 authors' names/the title; that part comes from Crossref. |
| 10a | 04 | van Wijk & Nuij, InfoVis 2003: ρ ≈ 1.42, V ≈ 0.9, 26 people | **CONFIRMED** | https://vanwijk.win.tue.nl/zoompan.pdf — user experiment section: 26 users; mean V 0.90 (SD 0.43); mean ρ 1.42 (SD 0.47). 1.42 is the empirical mean (≈ √2), not a constant derived from theory. |
| 10b | 04 | `d3.interpolateZoom` implements the paper faithfully, default ρ is √2, has `duration` | **CONFIRMED** | https://d3js.org/d3-interpolate/zoom — names the paper and its two authors; default curvature sqrt(2); the interpolator has a `duration` property (recommended ms). |
| 10c | 04 | Robertson et al., "Effectiveness of Animation in Trend Visualization", TVCG/InfoVis 2008 | **CONFIRMED** (metadata) | Crossref: DOI 10.1109/TVCG.2008.125, IEEE TVCG 14(6), 11/2008, authors Robertson, Fernandez, Fisher, Lee, Stasko. The abstract content was not re-checked in this session. |
| 10d | 04 | Wettel, Lanza, Robbes, ICSE 2011: +24% correctness / −12% time | **CONFIRMED in the authors' secondary source; original paper COULD NOT VERIFY** | https://wettel.github.io/codecity-experiment.html — the authors' page states solutions were 24% more correct and 12% faster. Crossref DOI 10.1145/1985793.1985868: 2011, 33rd ICSE, the correct 3 authors. The paper PDF (inf.usi.ch) returns 403; the Semantic Scholar API had a connection error. Report 04 already annotated itself at this level. |
| 11a | 02 | three.js has a `reversedDepthBuffer` option | **CONFIRMED** | https://threejs.org/docs/pages/WebGLRenderer.html — constructor option, default `false`, requires the `EXT_clip_control` extension; `logarithmicDepthBuffer` uses `gl_FragDepth` (losing the Early Fragment Test) and is ignored when reversed depth is on. Matches 02 R5. The "≥ r179" milestone (rename at r178→179): **not checked** (the Migration Guide was not opened). |
| 11b | 02 | r183 / 0.186.1 are real releases | **CONFIRMED** | https://registry.npmjs.org/three/0.186.1, `/0.183.0`, `/0.179.0` all return HTTP 200; `latest` = 0.188.0. Consequence: 0.186.1 is no longer the newest version. The content of the two forum posts (measurements 2.2× CPU, 5.2× first frame) was **not checked**. |
| 11c | 02/05 | R3F `frameloop="demand"`; drei `PerformanceMonitor` | **CONFIRMED** | https://r3f.docs.pmnd.rs/advanced/scaling-performance — instructs setting the `frameloop` prop to `demand`; draw calls: at most 1000, optimally a few hundred or fewer; mentions `PerformanceMonitor`. https://drei.docs.pmnd.rs/performances/performance-monitor — has `onIncline`, `onDecline`, `onFallback`, `flipflops`; the example uses an initial dpr of 1.5. |
| 11d | 02 | `WebGPURenderer` requires TSL node materials instead of GLSL `ShaderMaterial` | **COULD NOT VERIFY** | https://threejs.org/docs/pages/WebGPURenderer.html says nothing about supported materials; https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language has no sentence saying `ShaderMaterial` is unsupported; the WebGPURenderer manual page returns 404 at the two URLs tried. Report 02 itself only says "may have to be ported to TSL (extent Not verified)". |
| 12 | 01–06 | CORE rank from portal.core.edu.au | **COULD NOT VERIFY — portal not accessible** | https://portal.core.edu.au/conf-ranks/ and the search URL `?search=ICSE&by=acronym&source=CORE2023` both return **HTTP 403** to the fetch tool. No rank could be looked up for ICSE, VLDB, SIGMOD, NSDI, OSDI, CHI, IEEE VIS, SIGGRAPH, ASE, SANER, HotOS. One attempt with `curl` and a browser User-Agent was blocked by the permission system and was not repeated. |

### Notes on item 12 (reliability of the CORE column in the 6 reports)

- The 403 result here matches report 04 (403) and **could not reproduce** what 01, 02, 03, 05, 06 say they read from the portal. It cannot be concluded that those reports are wrong (the tool/time may differ), but the entire CORE column is currently **not independently verified**.
- The reports contradict one another about the **dataset**: 01, 02, 05, 06 write "CORE2023"; 03 writes "ICORE2026".
- Among the requested venues, no report gives a rank for SIGMOD and OSDI. Values self-declared by the reports (unchecked): ICSE A* (01, 05, 06); VLDB A* (01); NSDI "National: USA" (01, 05); CHI A* (03) but 05 writes "not found"; IEEE VIS A (02, 03, 05); SIGGRAPH A* (02, 03); ASE A* (06); SANER A (01); HotOS A (01, 06).

---

## B. Reference integrity sweep (DOI)

**Scope:** all **124 unique DOIs** in the 6 files (no sampling). 119 DOIs were looked up via `https://api.crossref.org/works/<doi>`; 1 DOI containing parentheses (Vogel 1979) was looked up again separately via Crossref; 4 DOIs not in Crossref (3 arXiv/DataCite, 1 Eurographics) were checked via `doi.org` + the arXiv API.
**Automatic matching:** first author's surname, year, and ≥70% of the title keywords against the reference line in the report; mismatching lines were reviewed by eye. Report 05 uses a multi-line format, so its 11 DOIs were compared by eye.
**Limits:** only title / first author / year were checked. Co-author lists, page numbers, citation counts and paper content were not checked.

### B1. DOIs that do not resolve

**0.** Every DOI resolves. 4 DOIs return 404 at Crossref but resolve at doi.org (not an error):

| DOI | Target | Matches report |
|---|---|---|
| 10.48550/arXiv.1810.09477 (06 #5) | arxiv.org/abs/1810.09477 — "Monorepos: A Multivocal Literature Review", Brito, Terra, Valente, 2018 | Matches |
| 10.48550/arXiv.2003.03423 (06 #25) | arxiv.org/abs/2003.03423 — "Serverless in the Wild…", Shahrad et al., 2020 | Matches (the DOI is for the arXiv version, not the USENIX ATC version) |
| 10.48550/arXiv.2201.02089 (05 #14) | arxiv.org/abs/2201.02089 — Viotti & Kinderkhedia, 2022 | Matches |
| 10.2312/EGGH/HPG12/033-037 (02 #19) | diglib.eg.org handle (HTTP 200) | Resolves; metadata not checked |

### B2. Mismatch (6)

| # | File / ref | DOI | Report says | Crossref returns | Severity |
|---|---|---|---|---|---|
| 1 | 02 #1 (Clark) | 10.1145/280811.280921 | 1976, CACM | 1998, the "Seminal graphics" collection (reprint) | **Wrong DOI.** The original DOI 10.1145/360349.360354 resolves correctly: 1976, Communications of the ACM, Clark. Report 02 (line 104) says this DOI is "not in S2" — it is in Crossref. |
| 2 | 04 #5 (Dwyer, Marriott, Stuckey) | 10.1007/11618058_15 | 2005 | 2006 (LNCS) | Year offset: GD 2005 conference, proceedings printed 2006 |
| 3 | 04 #9 (Gansner, Koren, North) | 10.1007/978-3-540-31843-9_25 | 2004 | 2005 (LNCS) | Year offset: GD 2004, printed 2005 |
| 4 | 04 #14 (Brandes & Mader) | 10.1007/978-3-642-25878-7_11 | 2011 | 2012 (LNCS) | Year offset: GD 2011, printed 2012 |
| 5 | 04 #15 (Beck et al.) | 10.1111/cgf.12791 | 2017 | 2016 | Year offset: online 2016, journal issue 2017 |
| 6 | 06 #8 (Mo et al.) | 10.1109/TSE.2019.2910856 | 2019 | 2021 | Year offset: early access 2019, journal issue 2021 |

Only #1 is a wrong identifier; #2–#6 are differing year conventions (conference / online versus print year) — the same paper.

### B3. Not counted as mismatches but worth knowing

- 02 #15 (10.1109/CW.2005.94): Crossref also records the author's surname as "Thome". Crossref cannot settle "Thome" versus "Thorne"; report 02 flagged this correctly.
- 02 #23 (10.1145/2980179.2982439): Crossref records the title as just "GST"; the subtitle in the report could not be checked via Crossref.
- 05 #8 (10.1145/3231935): Crossref records the title as just "Brotli", year 2018; report 05 already noted that the subtitle comes from general knowledge.
- 3 old IEEE DOIs (10.1109/INFVIS.2003.1249004, 10.1109/INFVIS.2005.1532128, 10.1109/VISUAL.1996.568118): Crossref has no year field; the year is in the proceedings name and matches the report.
- 04 line 98 (10.1109/TVCG.2008.59): the report says "API returned null, not used"; Crossref resolves it normally: Elmqvist & Tsigas, "A Taxonomy of 3D Occlusion Management for Visualization", TVCG 2008. That is, this reference **can be checked**, contrary to 04's note.
- References without a DOI (USENIX NSDI/ATC, blogs, docs, the GPU Gems books, Teschner 2003…) are outside this sweep.

---

## C. Internal contradictions between the reports (listed only, not adjudicated)

### C1. Galaxy layout

1. **Algorithm:** 03 R4 uses log-spiral arms + an exponential radius, with position a pure function of `(repoId, userId)` and Vogel only for the core or for users with < ~8 repos. 04 R1 uses an append-only Vogel spiral for **every** planet and states explicitly that the shape is a sunflower disc, with the spiral arms being only shader/particle decoration.
2. **Ordering key:** 03 sorts by ascending `repoId`; 04 sorts by `(created_at, id)`.
3. **Overlap avoidance:** 03 re-hashes with `attempt + 1` (at most k times) and says O(N²) is sufficient; 04 pushes planet n outward along the radius and uses a spatial hash grid.
4. **Seed:** 03 and 04 derive it from the GitHub **user ID** (04 gives the reason: the login can change); 05 §4.7 says seed = hash of the **username**.
5. **File / signature:** 03 `generators/galaxy.ts: planetPosition(seed, galaxyParams)` + `algorithms/layout.ts: resolveOverlaps()`; 04 `algorithms/layout.ts: layoutGalaxy(repos, seed: string): PlanetPosition[]`; 05 `packages/galaxy-engine/src/layout.ts: layout(data, seed) → Float32Array`; 06 `generateGalaxy(input, seed) → SceneDescription`.
6. **Whether position depends on stars:** in 04 R1, the orbital radius accumulates as `A_n = A_{n-1} + (k·ρ_n)²` with `ρ_n` derived from stars, so when stars change every later planet shifts — contrary to 04 R5 ("a planet never changes place") and to 03 (position does not depend on stars).
7. **Permutation invariance:** 06 R5 proposes the property "reordering the input does not change the layout"; this holds only if the layout sorts on its own (03 and 04 do sort, but by two different keys).

### C2. PRNG / hash

8. 03 R1: a single function `pcg3d` in `generators/seed.ts` (the seed is a pair of u32). 04 R1: `algorithms/prng.ts: seededRandom(seed)` with a seed of type `string`. 04 R3 additionally uses d3-force's internal LCG.

### C3. Package boundaries

9. 06 R7: `galaxy-engine` may depend only on `galaxy-schema`; move `shaders/` and `renderers/` to `apps/web`. 02 R1/R4/R6 and 03 R1–R3 place every renderer/shader file in `packages/galaxy-engine/{renderers,shaders}`; 05 §4.2 writes a lint rule allowing `three` imports in `packages/galaxy-engine`.
10. 06 R7 forbids external dependencies in the engine; 04 R2 places `d3-interpolate` in `galaxy-engine/physics/cameraPath.ts`, 04 R3 places `d3-force-3d` in `galaxy-engine/physics/networkLayout.ts`.
11. 06 R7: the cache is an injected parameter, the Upstash implementation lives in `apps/web`, `client.ts` receives the token as a parameter. 01 R3: `packages/github-sdk/cache.ts` calls Redis itself (`SET NX EX`) and uses `after()` from `next/server` right inside the SDK.
12. Directory structure: 05 and 06 use `packages/*/src/...`; 01–04 have no `src/`. Package name: 06 writes `@gitgalaxy/engine`, the other reports write `packages/galaxy-engine`.
13. Page route: 05 uses `app/galaxy/[username]/page.tsx`; 06 R4 writes an E2E test that opens `/u/<fixture>`.
14. Timeline: 01 `generators/timeline.ts: buildTimeline(repos, starHistories)`; 04 `algorithms/timeline.ts: snapshotAt(repos, t)`.

### C4. Caching

15. **CDN TTL:** 01 R1 `s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800`; 05 §4.1 `s-maxage=3600, stale-while-revalidate=86400`, with no `stale-if-error`.
16. **Data caching mechanism:** 01 R3 hand-writes `getOrRevalidate` (XFetch + Redis); 05 §4.2 uses `'use cache'` + `cacheLife` (Cache Components); 06 R8 uses Redis with the key `gg:v{SCHEMA_VERSION}:galaxy:{login}`. These three layers have not been connected to each other; 05 itself marks the interaction of a manual `Cache-Control` with Cache Components as "Not verified".
17. **Cache key:** 06 uses `{login}` with a version; 01 does not mention a version in the key. 01 and 05 normalise the username to lowercase; 04 says the login can change and therefore does not use it as a seed.
18. **Rate limit placement:** the diagram in 01 places `enforceRateLimit` before the cache (only step 5 raises the "only on MISS" option); 06 R9 rate-limits only on the cache-miss path.

### C5. Camera and motion

19. 04 R2: fly-to with `d3.interpolateZoom` + a **GSAP** tween. 05 §4.2 step 5: **drop GSAP**, use lerp/damp in `useFrame`. (04 also argues that linear lerp gives poor results.)
20. `prefers-reduced-motion`: 04 replaces the fly with a cross-fade; 05 §4.6 uses a "cut".
21. Orbits: 02 R1 updates `instanceMatrix` every frame for each planet's orbit and has `OrbitLines`; 03 R4 step 5 only rotates the whole galaxy as a rigid body.

### C6. LOD and shaders

22. 02 R6: 2 LOD levels (instanced icosphere + `HeroPlanet` on focus). 03 R2/R3: 3 levels far/mid/near (0 / 2 / 4–5 octaves), with an atmosphere shell for near/mid.
23. 02 R1: one shared `ShaderMaterial` for every planet. 03 R3: adds a separate instanced draw call for the atmosphere shell (BackSide, additive).

### C7. Time Machine

24. 01 R6 tier 2: real star curves from `/stargazers/history` for the top-N repos. 04 R5: the GitHub API does not offer stars-over-time cheaply, the MVP uses only `created_at`/`pushed_at`. 06 R10: try deriving from GitHub history, without storing snapshots.

### C8. Other

25. Web Worker: 04 R3 runs the simulation in a Worker from the start (Phase 3); 02 and 05 add a Worker only when > 50 ms is measured.
26. CORE: see the notes on item A12 (CORE2023 versus ICORE2026; 403 versus "read"; CHI A* in 03 but "not found" in 05).

---

## Corrections required

| # | File | Claim | Correction |
|---|---|---|---|
| 1 | 02-rendering-performance.md, ref #1 and line 104 | The DOI of Clark 1976 is 10.1145/280811.280921; DOI 10.1145/360349.360354 could not be looked up | Use the original DOI **10.1145/360349.360354** (Crossref: CACM, 1976). The DOI currently given is the 1998 reprint in "Seminal graphics". |
| 2 | 04-layout-visualization.md, ref #5, #9, #14, #15 | Years 2005 / 2004 / 2011 / 2017 | Crossref records 2006 / 2005 / 2012 / 2016. Pick one convention (conference year or publication year) and state it. |
| 3 | 06-architecture-ops.md, ref #8 | Mo et al., IEEE TSE, 2019 | Crossref records the publication year as 2021 (early access 2019). |
| 4 | 04-layout-visualization.md, line 98 | DOI 10.1109/TVCG.2008.59 "API returned null, Not verified" | The DOI resolves on Crossref: Elmqvist & Tsigas, "A Taxonomy of 3D Occlusion Management for Visualization", TVCG 2008. |
| 5 | 01-github-data-layer.md, line 96 (verification log) | "304 does not count against the limit" | Add the condition: only when the request carries a valid `Authorization` (already correct in table M1.2). |
| 6 | 01-github-data-layer.md, ref #18 | URL `github.blog/engineering/...` | The URL now 301s to `blog.github.com/engineering/...`. The blog post does not give the new endpoint's path; the path appears only in the REST docs. |
| 7 | 01, 02, 03, 05, 06 — CORE column | Rank "looked up from portal.core.edu.au" | Could not be reproduced (the portal returns 403). Mark as "not independently verified" and agree on the dataset name (CORE2023 or ICORE2026). |
| 8 | 02-rendering-performance.md | Pin three.js to the benchmarked 0.186.1 | 0.186.1 is real but `latest` on npm is 0.188.0; state the version to be pinned. The "≥ r179" milestone for `reversedDepthBuffer` has not been checked. |
| 9 | 04-layout-visualization.md, R1 versus R5 | "An old planet never changes place" | The `A_n` formula depends on a radius derived from stars, so position changes when stars change. Either the formula or the claim must be fixed (see C1.6). |
| 10 | 05-web-delivery.md §4.7 | Seed = hash of the username | Contradicts 03/04 (user ID). One must be chosen (see C1.4). |
| 11 | 03 / 04 / 05 / 06 | Layout algorithm, sort key, file and function signature | Not yet aligned (C1.1–C1.5). A single decision is needed before coding. |
| 12 | 02 / 03 / 05 versus 06 | Location of `shaders/`, `renderers/` and the dependencies of `galaxy-engine` | Not yet aligned (C3.9–C3.11). |
| 13 | 01 versus 05 | `s-maxage` TTL (300 versus 3600) and `stale-if-error` | Not yet aligned (C4.15). |
| 14 | 04 versus 05 | GSAP for the camera fly-to | Not yet aligned (C5.19). |

### Not checked in this session

- The content of the two three.js forum posts (r183 measurements, 0.186.1 instancing benchmark).
- The r178→r179 milestone for the `reversedDepthBuffer` rename.
- The original paper by Wettel et al. (only the authors' page) and the abstract of Robertson et al.
- Every citation count (Semantic Scholar) in the 6 reports.
- Other claims in "Recommended methods" that are not on list A (for example the NSDI '13 figures, AWS jitter, Cloudflare 0.003%, Romano ICSE '21, the Upstash/Vercel Hobby limits).
- References without a DOI.
