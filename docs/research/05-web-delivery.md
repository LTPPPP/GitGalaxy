# 05 — Web delivery, loading and front-end runtime architecture (`apps/web`)

> Scope: page load performance, where the galaxy is computed, state/data-fetching architecture, OG image, progressive enhancement + accessibility, client-side observability.
> Research date: 2026-12-22. The repo is currently empty (greenfield), so every "file" below is a **planned** file.
> Convention: any figure not taken directly from a source is marked **"Estimated impact"**. Any field that could not be checked is marked **"Not verified"**.
> Scores (0–100) are the author's assessment against the assigned rubric, not measurements.

## 0. Executive summary

No method reaches tier S: no controlled, peer-reviewed experiment measuring directly on the Next.js + R3F stack was found. The tier A methods rest on official documentation + indirect evidence from papers.

| # | Method (tier A) | Score | Problem |
|---|---|---|---|
| 1 | CDN cache for the galaxy JSON (`s-maxage` + `stale-while-revalidate`) + Brotli | 89 | 1, 2 |
| 2 | Static shell (Server Components / Cache Components) + lazy-load the canvas with `next/dynamic` | 85 | 1 |
| 3 | "DOM mirror": a semantic HTML repo list, rendered on the server — at once the LCP, the alternative for screen readers, and the fallback | 84 | 1, 5 |
| 4 | Transient state: no `setState` in `useFrame`, use ref + `store.getState()` | 83 | 3 |
| 5 | OG image with `next/og` (`ImageResponse`) + CDN cache | 83 | 4 |
| 6 | `prefers-reduced-motion` + Pause button | 82 | 5 |
| 7 | Server normalizes the data, layout is a seeded pure function running on the client | 81 | 2 |
| 8 | RUM: `useReportWebVitals` + frame-time sampling | 80 | 6 |

Things that should **not** be done in the 30-day MVP: Web Worker for layout, binary payload, streaming NDJSON, headless Chromium for OG, `@react-three/a11y`, pixel-diff visual regression for WebGL. Reasons in section 2.

One thing in the KPIs needs fixing: "cached galaxy load < 1 s" does not say what is being measured. A proposed redefinition is in section 5.1.

---

## 1. Problems

### P1 — Load time: the 3D bundle is heavy relative to the < 1 s target
- Measured sizes (bundlejs.com API, gzip, bundling all exports, 2026-12-22): `three@0.188.0` 195 kB (760 kB raw); `@react-three/fiber@9.8.2` 259 kB (960 kB raw — composition of the dependencies bundled along with it: Not verified); `gsap@3.15.1` 28 kB; `zustand@5.1.1` 3.67 kB; `@tanstack/react-query@5.108.9` 17.2 kB; `web-vitals@6.2.3` 3.31 kB. `@react-three/drei`: bundlejs returned an error, Not verified.
- Comparison: Web Almanac 2025 — median JavaScript per page 708 KB desktop / 646 KB mobile; p90 around 2 MB. Lab TBT median 1,916 ms on mobile versus 92 ms on desktop. That is, three + R3F alone already take up most of the web's "median budget".
- WProf (NSDI 2013): computation accounts for up to 35% of the page load critical path; synchronous JavaScript blocks HTML parsing.

### P2 — Where to compute the galaxy, and what form the payload takes
- Verified Vercel limits: a Function response is at most 4.5 MB (except streamed responses); the CDN only caches responses ≤ 10 MB; Hobby has 4 CPU-hrs Active CPU, 1,000,000 invocations, 100 GB Fast Data Transfer per month.
- Decisions: normalize on the server or the client; run layout on the main thread or in a Worker; JSON or binary.

### P3 — State between the React UI and the render loop
- React re-rendering every frame will kill 60 FPS. The R3F docs say it outright: no `setState` in `useFrame`.

### P4 — OG image for $0
- A 1200x630 image is needed for `/api/og/:username`, with no budget for a headless browser.

### P5 — Progressive enhancement + accessibility
- MDN: `<canvas>` content is not exposed to accessibility tools. WCAG 2.2 (W3C Recommendation, 12/12/2024) requires 1.1.1 (text alternative, A), 2.1.1 (keyboard, A), 2.2.2 (pause/stop/hide for automatic motion > 5 s, A).
- Chrome has removed the automatic SwiftShader fallback (deprecation started in Chrome 130; an estimated ~2.7% of WebGL contexts use SwiftShader — per the blink-dev thread, **read only through search results, the original page was not opened**). Consequence: a share of users will be unable to create a WebGL context, so a fallback is mandatory.

### P6 — Client-side observability + regression testing
- Real CWV + FPS need to be measured; bundle size regressions need to be blocked. Lighthouse on free CI varies widely (the Lighthouse docs themselves say so).

---

## 2. Candidate methods

Citations column: Semantic Scholar API, queried 2026-12-22. CORE column: portal.core.edu.au, source CORE2023, queried 2026-12-22. "N/A" = the source is not a paper.

### P1 — Load time

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 CDN cache `s-maxage` + SWR for JSON, immutable assets, Brotli | Vercel CDN Cache docs; Vercel Compression docs; Alakuijala et al., "Brotli" | Docs; ACM TOIS | 2026; 2018 | N/A (journal) | 93 | Vercel docs: Brotli is 14% smaller than gzip (JS), 21% (HTML), 17% (CSS). A cache HIT skips the function entirely | Low | Yes | **89** | A |
| 1.2 Static shell + `next/dynamic` (`ssr:false`) for the canvas | Next.js docs "Lazy Loading", "Caching" (16.5); web.dev code-splitting; WProf | Docs; NSDI | 2026; 2013 | NSDI: "National: USA" | WProf: Not verified | No direct measurement. WProf: computation up to 35% of the critical path | Low | Yes | **85** | A |
| 1.3 Preload the canvas chunk on intent (hover/focus, `requestIdleCallback`) | Next.js docs "Preloading before interaction" | Docs | 2026 | N/A | N/A | No figures | Low | Yes | 70 | B |
| 1.4 Trim the three.js bundle (named imports, drop GSAP, avoid drei's barrel) | bundlejs (measured); three.js forum (not an official source) | N/A | 2026 | N/A | N/A | Dropping GSAP: saves at most 28 kB gzip (measured). Tree-shaking three: the forum reports 773→590 kB minified with a third-party plugin, not an official figure | Medium | Partial | 66 | C |
| 1.5 Dependency-aware load scheduler | Polaris; Vroom | NSDI; SIGCOMM | 2016; 2017 | "National: USA"; A* | Polaris: Not verified; Vroom: 62 | Polaris: PLT reduced 34% median, 59% p95 | Very high (requires modifying the server/client loader) | No | 57 | C |

Remarks: 1.5 has the strongest scientific evidence but is incompatible with Vercel + Next.js and a solo dev. Next.js already does the "know the dependencies in advance" part itself through route-level code splitting and prefetch.

### P2 — Where to compute + payload

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 2.1 Server normalize + cache; layout is a seeded pure function in `packages/galaxy-engine`, running on the client (and on the server for OG) | Next.js Caching docs (`use cache`, ISR, App Shell); Vercel Functions Limits | Docs | 2026 | N/A | N/A | No figures. Limits: response 4.5 MB, CDN cache 10 MB | Low | Yes | **81** | A |
| 2.2 Web Worker + transferable typed arrays | web.dev "off-main-thread" (Surma); MDN Transferable objects | Docs | n/a | N/A | N/A | PROXX: the non-OMT version froze the UI for 6 s on a feature phone; the OMT version took 12 s but stayed responsive throughout. ArrayBuffer transfer is zero-copy (MDN) | Medium | Yes | 63 | C |
| 2.3 Binary payload (typed arrays / MessagePack / Protobuf) | Viotti & Kinderkhedia, "A Survey of JSON-compatible Binary Serialization Specifications" | arXiv preprint | 2022 | N/A | Not verified | The abstract has no headline figure; Not verified | High | Yes | 46 | C |
| 2.4 Streaming / progressive (NDJSON, nested Suspense) | Vercel docs (streamed responses are not subject to the 4.5 MB limit); R3F "Scaling performance" (nested loading) | Docs | 2026 | N/A | N/A | No figures | High | Yes | 52 | C |

Remarks:
- web.dev states clearly that the goal of a Worker is "reducing risk", not being faster, and that if the stringified JSON is < 10 KB the copy is negligible. Laying out 1,000 planets is O(n) arithmetic — **Estimated impact**: under 1 frame on desktop. Only move to a Worker when a long task > 50 ms is measured (threshold per web.dev "Optimize long tasks") at 4x CPU throttle.
- Payload: **Estimated** ~100–200 bytes of JSON per repo → 1,000 repos ≈ 100–200 KB raw, a few tens of KB after Brotli. Vercel compresses `application/json` automatically; `application/octet-stream` is **not** in the list of compressed MIME types that the docs enumerate (the list is "not exhaustive"). Binary could be sent uncompressed → possibly worse than JSON. This is the main reason 2.3 is ruled out.
- If something more compact is needed: columnar JSON (struct-of-arrays: `{ names: [...], stars: [...], lang: [...] }`) — still JSON, still compressed, and it maps straight into a `Float32Array` for `InstancedMesh`.

### P3 — State + data fetching

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 3.1 Transient updates: mutate a ref in `useFrame`, read the store with `getState()` / `subscribe` | R3F docs "Performance pitfalls"; Zustand README "Transient updates" | Docs | 2026 | N/A | N/A | No measurements; it is the official guidance | Low | Yes | **83** | A |
| 3.2 `PerformanceMonitor` + adaptive DPR | R3F docs "Scaling performance" | Docs | 2026 | N/A | N/A | No figures | Low | Yes | 73 | B |
| 3.3 TanStack Query for client-initiated fetches (compare, explore) | TanStack Query docs "Important defaults" | Docs | 2026 | N/A | N/A | No figures | Low | Yes | 71 | B |
| 3.4 `frameloop="demand"` + `invalidate()` | R3F docs "Scaling performance" | Docs | 2026 | N/A | N/A | No figures (docs: saves battery) | Medium | Yes | 66 | C |

The only figure found in the R3F docs: a benchmark of 510 `TextGeometry` on an Apple M1 — three.js at around 20 fps when spread out with `startTransition` versus 5 fps when created all at once; this is about concurrency, not about transient updates.

Note on TanStack Query: by default cached data is considered stale immediately, it refetches on mount / focus / reconnect, `gcTime` is 5 minutes, and it retries 3 times. `staleTime` must be set, otherwise the galaxy is refetched every time the window is focused. For the `/galaxy/[username]` page, data flows through a Server Component, so TanStack Query is **not needed** for the initial load.

3.4 is used for reduced-motion mode (section 5), not by default, because the galaxy has continuously moving orbits.

### P4 — OG image

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 4.1 `next/og` `ImageResponse` (Satori + Resvg) + CDN cache | Next.js docs `ImageResponse`, `opengraph-image`; Vercel OG docs; Vercel blog (10/10/2022) | Docs / vendor blog | 2026; 2022 | N/A | N/A | Self-reported by Vercel: P99 TTFB 4.96 s → 0.99 s, P90 4 s → 0.75 s versus the old Chromium version; 500 KB versus 50 MB; 800 ms on average over 100,000+ images | Low | Yes | **83** | A |
| 4.2 Headless Chromium screenshot (`puppeteer-core` + `@sparticuz/chromium`) | Vercel Functions Limits docs | Docs | 2026 | N/A | N/A | Negative: cold boot ~4 s (Vercel blog); needs ≥ 1,600 MB RAM; bundle close to the 250 MB limit | High | Partial | 47 | C |
| 4.3 Client capture `canvas.toBlob` + upload to Vercel Blob | MDN `getContext` (`preserveDrawingBuffer`); Vercel Blob pricing | Docs | 2026 | N/A | N/A | No figures. Hobby: 1 GB, 2,000 advanced operations (uploads) / month | High | Partial | 49 | C |

Remarks:
- The 4.1 figures are self-reported by the vendor, compared against their own old version, not a controlled benchmark.
- 4.2: Hobby only has 4 CPU-hrs/month, and headless Chrome no longer falls back to SwiftShader for WebGL automatically.
- 4.3: opens a trust boundary (anyone can upload an arbitrary image to be served under your domain) and has a ceiling of 2,000 uploads/month. Exceeding the Blob limit on Hobby means losing access to Blob for 30 days.
- A "Download PNG" feature done purely on the client (no upload) costs $0 and carries none of the risks above — it should be done, but it does not replace the OG image.

### P5 — Progressive enhancement + accessibility

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 5.1 DOM mirror: a semantic HTML repo list/table, with structure + navigation + description | WCAG 2.2 SC 1.1.1, 2.1.1; MDN `<canvas>`; Zong et al.; Lundgard & Satyanarayan; Kim et al.; Elavsky et al. (Chartability) | W3C Rec; CGF (EuroVis); IEEE TVCG (VIS) | 2024; 2022; 2022; 2021; 2022 | EuroVis: B; IEEE VIS: A | 128; Not verified; 162; 89 | Zong: a study with 13 blind/low-vision users — a structured design helps them picture the data spatially and choose the level of detail. Lundgard: 30 blind + 90 sighted people ranked useful content significantly differently | Low | Yes | **84** | A |
| 5.2 `prefers-reduced-motion` + Pause button | WCAG 2.2 SC 2.2.2 (A), 2.3.3 (AAA); MDN | W3C Rec; Docs | 2024 | N/A | N/A | No figures. MDN: baseline since 01/2020; scale/pan motion can trigger vestibular disorders | Low | Yes | **82** | A |
| 5.3 WebGL detection + 2D SVG fallback shared with OG | R3F Canvas docs (`fallback` prop, error boundary); MDN `getContext` (`failIfMajorPerformanceCaveat`), WebGL best practices (`webglcontextlost`) | Docs | 2026 | N/A | N/A | No figures | Medium | Yes | 72 | B |
| 5.4 `@react-three/a11y` | GitHub pmndrs/react-three-a11y | N/A | n/a | N/A | N/A | No figures. 633 stars; version, last commit date, R3F v9 compatibility: Not verified | Medium | Unclear | 46 | C |

Remarks:
- 5.3 only reaches B, so by the rules it is not in the "recommend" group, but a 2D fallback is a **KPI requirement**. Build a minimal version: one SVG component `GalaxyMap2D` shared by the fallback and the OG image (the Vercel docs list embedded SVG as a supported feature of `@vercel/og`). One component, two places it is used.
- 5.1 replaces 5.4: keyboard navigation goes through the real HTML `<button>`/`<a>` elements in the DOM mirror; selecting a repo flies the camera to that planet. No separate a11y library is needed for the scene.
- Following Lundgard & Satyanarayan's 4-level model, the description should include: structure ("the galaxy consists of N planets, colored by language"), statistics ("the most-starred repo is X"), trends ("70% of repos are TypeScript"). Level 4 (domain context) is skipped.

### P6 — Observability + regression testing

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 6.1 RUM: `useReportWebVitals` + `sendBeacon` + frame-time sampling | Next.js docs `useReportWebVitals`; GoogleChrome/web-vitals; web.dev "Web Vitals"; Chrome docs "Long Animation Frames" | Docs | 2026; 2024 | N/A | N/A | Not applicable (measurement, not optimization) | Low | Yes | **80** | A |
| 6.2 Performance budget on CI: byte budget (hard block) + Lighthouse CI median of 5 runs (warning) | GoogleChrome/lighthouse-ci; Lighthouse `variability.md`; Daly et al. | Docs; ICPE | 2026; 2020 | ICPE: B | 49 | Lighthouse docs: the median of 5 runs is twice as stable as 1 run. No peer-reviewed study was found on how effectively Lighthouse CI catches regressions | Low | Yes | 77 | B |
| 6.3 Vitest snapshot for the layout function + Playwright smoke test | Playwright docs | Docs | 2026 | N/A | N/A | No figures | Low | Yes | 68 | C |
| 6.4 Playwright pixel-diff visual regression for WebGL | Playwright docs "Visual comparisons"; Chromium SwiftShader docs | Docs | 2026 | N/A | N/A | No figures. Playwright: rendering differs by OS, version, hardware, headless mode | High | Partial | 49 | C |

Remarks:
- The rubric has 15 points for "Performance improvement", so measurement/testing methods score low mechanically. 6.2 and 6.3 are cheap guardrails and should still be in place even though they do not reach A (section 4.9).
- Daly et al. (MongoDB, ICPE 2020) use change point detection because performance test results on CI are noisy. It follows that putting a hard threshold on Lighthouse's timing metrics on a GitHub-hosted runner will be flaky; hard thresholds should only be put on byte counts (deterministic).
- Vercel Speed Insights free tier: 10,000 events / 30 days (rolling), only the Real Experience Score, no per-CWV breakdown, and exceeding the limit stops collection for at least 14 days. Not enough to check the KPIs → a dedicated endpoint is needed.
- LoAF is only available on Chrome/Edge 123+, not on Firefox/Safari → FPS must be measured from the `useFrame` delta, with LoAF as a supplement.

### Background evidence on the impact of speed (used to set thresholds, not a "method")

| Source | Venue | Year | CORE | Citations | Verified content |
|---|---|---|---|---|---|
| Kohavi et al., "Online Controlled Experiments at Large Scale" | KDD | 2013 | A* | 454 | Bing slowed down 10% of users by 100 ms and another 10% by 250 ms for 2 weeks: "every 100msec improves revenue by 0.6%" (read from the PDF) |
| Miller, "Response time in man-computer conversational transactions" | AFIPS FJCC | 1968 | Not verified | 1151 | Origin of the 0.1 s / 1 s / 10 s thresholds (via Nielsen 1993) |
| Card, Robertson, Mackinlay, "The information visualizer" | CHI | 1991 | Not verified | 896 | As above |
| Nielsen, "Response Times: The 3 Important Limits" | NN/g (not peer-reviewed) | 1993 | N/A | N/A | 0.1 s: instantaneous; 1.0 s: limit for keeping the flow of thought; 10 s: limit for keeping attention |
| web.dev "RAIL" | Chrome team | n/a | N/A | N/A | Response < 100 ms; frame ≤ 10 ms; interactive ≤ 5 s on mid-range mobile + slow 3G, subsequent loads < 2 s |
| web.dev "Web Vitals" (updated 31/10/2024) | Chrome team | 2024 | N/A | N/A | Good: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, computed at p75, split mobile/desktop |
| web.dev "The business impact of Core Web Vitals" | Chrome team (case studies self-reported by businesses) | n/a | N/A | N/A | Vodafone: LCP 31% better → sales +8%; Tokopedia: LCP 55% better → session duration +23%; etc. |
| Web Almanac 2025, "Performance" | HTTP Archive | 2026 (data from 07/2025) | N/A | N/A | 48% of mobile sites and 56% of desktop sites pass CWV; good INP on mobile 77% |
| Arapakis, Bai, Cambazoglu, "Impact of response latency on user behavior in web search" | SIGIR | 2014 | A* | 177 | Content: Not verified (ACM DL returned 403) |

Note: Kohavi's figures are for a search engine with advertising revenue. GitGalaxy has no revenue; they are used as evidence that latency on the order of 100 ms has a measurable effect on behavior, not for forecasting.

---

## 3. Verification log

| Item | Verified via | Result |
|---|---|---|
| Current Next.js version | nextjs.org/blog | 16.5 (02/12/2026). Next.js 17 will drop webpack in early 2027. Cache Components launched in 16.0.0 |
| `next/dynamic`, `ssr:false` | Next.js docs "Lazy Loading" (updated 04/12/2026) | `ssr:false` cannot be used in a Server Component → it must be placed in a Client Component |
| Cache Components / PPR / ISR | Next.js docs "Caching" (updated 15/12/2026) | `cacheComponents: true` + `partialPrefetching: true`; enabled by default in `create-next-app`. Unknown param → returns the App Shell immediately, upgrades in the background, caches for subsequent visits. Bots are identified by user agent and rendered dynamically so the metadata is in `<head>` |
| `use cache` on serverless | As above | Caches in-memory by default, not durable across requests on serverless; `use cache: remote` is needed for durability |
| `ImageResponse` | Next.js docs (updated 15/12/2026) | Import `next/og`; default 1200x630; flexbox + a subset of CSS only; bundle at most 500KB; fonts `ttf`/`otf`/`woff` |
| `opengraph-image` | Next.js docs (updated 12/11/2026) | `params` is a Promise since v16.0.0; generated images are cached by default unless a Request-time API or uncached data is used |
| `optimizePackageImports` | Next.js docs | Still experimental; `three`/drei are **not** in the default list |
| Vercel CDN cache | vercel.com/docs/caching/cdn-cache (16/12/2026) | Available on every plan. Requires `s-maxage`; conditions: GET/HEAD, no `Authorization`, no `set-cookie`, ≤ 10MB. Cached per region, best-effort |
| Vercel Function limits | vercel.com/docs/functions/limitations (11/12/2026) | Hobby: 300 s, 2 GB / 1 vCPU; response 4.5 MB; bundle 250 MB |
| Vercel Hobby | vercel.com/docs/plans/hobby (12/11/2026) | 100 GB transfer, 1,000,000 invocations, 4 CPU-hrs, 360 GB-hrs; exceeding them means waiting 30 days |
| "Hobby is for non-commercial use only" clause | fair-use-guidelines, plans/hobby | **Not verified** — the two pages read do not contain this sentence |
| Vercel Compression | vercel.com/docs (08/11/2026) | gzip + Brotli; `application/json` is compressed |
| Vercel Speed Insights | docs (23/09/2026) | Free: 10,000 events/30 days, RES only |
| Vercel Blob | docs (16/12/2026) | Hobby: 1GB, 10,000 simple ops, 2,000 advanced ops, 10 GB transfer |
| R3F pitfalls / scaling / Canvas | r3f.docs.pmnd.rs | All three pages read; the site states v9.8.2 |
| Zustand transient updates | README on GitHub (main) | Has a section "Transient updates (for often occurring state-changes)" |
| TanStack Query defaults | tanstack.com docs (latest) | Read; version number on the page: Not verified |
| WCAG 2.2 | w3.org/TR/WCAG22 | W3C Recommendation 12/12/2024. Verbatim text of SC 2.5.7 and 2.5.8: Not verified (page was truncated) |
| `prefers-reduced-motion` | MDN | Baseline since 01/2020 |
| Playwright snapshots | playwright.dev/docs/test-snapshots | pixelmatch; `threshold` defaults to 0.2 |
| Lighthouse variability | GitHub GoogleChrome/lighthouse | "The median Lighthouse score of 5 runs is twice as stable as 1 run"; advises avoiding free / burstable CI |
| Lighthouse CI | GitHub GoogleChrome/lighthouse-ci | Apache-2.0; examples use `@lhci/cli@0.18.x`; latest version: Not verified |
| web-vitals | GitHub GoogleChrome/web-vitals | ~3K brotli; `onCLS` Chromium only; Apache 2.0 |
| LoAF | developer.chrome.com | Chrome/Edge 123+; Firefox, Safari not yet supported |
| SwiftShader fallback removed | Search results (blink-dev, Chromium docs) | **Original page not read.** Current rollout status: Not verified |
| Web Almanac 2025 JavaScript chapter | almanac.httparchive.org/en/2025/javascript | 404 — the Page Weight and Performance chapters were used instead |
| Kohavi KDD 2013 | Author's PDF, extracted with `pdftotext` | Confirmed the verbatim 100 msec / 0.6% sentence |
| Polaris | usenix.org (NSDI '16) | Confirmed title, authors, 34% median / 59% p95 |
| WProf | usenix.org (NSDI '13) | Confirmed title, authors, 35% critical path |
| Zong et al.; Lundgard & Satyanarayan; Viotti & Kinderkhedia | arxiv.org | Confirmed title, authors, venue; abstracts are summarized, not quoted verbatim |
| Citation counts | Semantic Scholar Graph API | Retrieved for 11 papers. Got 429 for: WProf, Polaris, Lundgard & Satyanarayan, Viotti & Kinderkhedia → Not verified |
| Year of Miller | Semantic Scholar returns "1899" (bad data) | Using 1968 per NN/g |
| Year of "Brotli" | Semantic Scholar: 2018; the DBLP key suggests 2019 | Official ACM page: Not verified |
| CORE rank | portal.core.edu.au, CORE2023 | SIGCOMM A*, WWW A*, KDD A*, SIGIR A*, ICSE A*, ASSETS A, IMC A, IEEE VIS A, ICPE B, EuroVis B, NSDI "National: USA". CHI: no row found in the returned results → Not verified |
| DOIs of Vroom, Kohavi, Arapakis, Zong, Elavsky, Kim, Brotli, Daly, Miller, Card | Semantic Scholar (externalIds) | Match |
| Package sizes | deno.bundlejs.com API | Bundlephobia blocked (Cloudflare). drei: error |
| Official code of the papers | — | Not checked → Not verified, unless stated otherwise in section 6 |

---

## 4. Recommended methods + repo mapping

Tier A only. Each item: problem → evidence → file → steps → benefit → risk → benchmark.

### 4.1 CDN cache for the galaxy JSON + Brotli (89, A)

- **Problem:** a galaxy view must not touch the GitHub API or a Function if the data already exists.
- **Evidence:** the Vercel CDN cache is available on Hobby; a Function response is cached when it has `s-maxage`; `stale-while-revalidate` serves the old copy while refreshing in the background. Brotli is 14% smaller than gzip for JS (Vercel docs); Alakuijala et al. (ACM TOIS) describe the algorithm.
- **File:** `apps/web/app/api/galaxy/[username]/route.ts`.
- **Steps:**
  1. A `GET` Route Handler returns the normalized JSON (schema from `packages/galaxy-schema`).
  2. Header: `Cache-Control: public, max-age=0, s-maxage=3600, stale-while-revalidate=86400` (the TTL values are **Estimated**, tune them to the GitHub rate limit).
  3. Do not set cookies and do not read `Authorization` in this route, otherwise the CDN will not cache.
  4. Normalize `username` to lowercase before using it as the cache key (308 redirect from the uppercase form) so the cache is not fragmented.
  5. A 404 for a non-existent user is cacheable too (status 404 is in the cacheable list) → blocks fake-username spam from hitting the GitHub API.
- **Expected benefit:** a cache HIT costs no invocation and no Active CPU (per Vercel's CDN model). TTFB on a HIT: **Estimated impact** under 100 ms from a nearby region.
- **Risks / trade-offs:** the cache is per region and best-effort — a galaxy with few viewers will be evicted, and the next visit is a MISS; a durable layer behind it is needed (Upstash Redis, in another agent's scope). Data is stale by at most `s-maxage` + SWR. Interaction between a manual `Cache-Control` header and Cache Components in a Route Handler: **Not verified** — read "Route Handlers with Cache Components" before coding.
- **Benchmark:** `x-vercel-cache: HIT` rate; TTFB p50/p95/p99 of `/api/galaxy/:username` split by HIT / MISS / STALE; response size (raw and `Content-Encoding: br`) for galaxies of 10 / 100 / 1,000 repos.

### 4.2 Static shell + lazy canvas (85, A)

- **Problem:** three + R3F (hundreds of kB gzip) block hydration of the whole route if imported statically.
- **Evidence:** Next.js docs — lazy loading reduces the amount of JavaScript needed to render a route; Server Components code-split automatically; with Cache Components, every route produces a static shell served straight from the CDN; an unknown param gets the App Shell immediately and is then upgraded in the background. WProf: computation up to 35% of the critical path.
- **File:**
  - `apps/web/next.config.ts` — `cacheComponents: true`, `partialPrefetching: true`.
  - `apps/web/app/galaxy/[username]/page.tsx` — Server Component: header, `<Suspense>` wrapping the part that reads `params` + data.
  - `apps/web/components/GalaxyCanvasLazy.tsx` — the only Client Component containing `dynamic(() => import('./GalaxyCanvas'), { ssr: false, loading })`.
  - `apps/web/components/GalaxyCanvas.tsx` — the only place that imports `three`, `@react-three/fiber`, `@react-three/drei`.
- **Steps:**
  1. Do not await `params` at the layout/page level; pass the promise down inside `<Suspense>` (matching the "Maximizing the static shell" pattern).
  2. The data-fetching function uses `'use cache'` + `cacheLife`, with `username` as its parameter.
  3. The `loading` of `dynamic` is a fixed-size (full-viewport) placeholder so that CLS = 0.
  4. Add a `no-restricted-imports` lint rule forbidding imports of `three` / `@react-three/*` outside `GalaxyCanvas.tsx` and `packages/galaxy-engine`. This is what keeps code-splitting from being broken later on.
  5. Drop GSAP: do the camera fly-to with lerp/damp in `useFrame` (the R3F docs recommend animating in the frame loop). Saves at most 28 kB gzip (measured with bundlejs).
- **Expected benefit:** LCP comes from the shell's HTML and does not depend on the 3D chunk. **Estimated impact**: the route's JS before the canvas loads drops by exactly the size of the 3D chunk.
- **Risks / trade-offs:** one extra request for the chunk (docs: each lazy component adds one network request). `use cache` is in-memory by default and not durable on serverless → do not treat it as the primary cache; the CDN (4.1) is the primary cache. Bots get dynamic rendering: if the data source fails at request time, the bot gets a 500 → `generateMetadata` must have a static fallback branch.
- **Benchmark:** JS kB (gzip) of the `/galaxy/[username]` route before and after the canvas chunk loads (Next.js bundle analyzer); LCP, TBT, CLS (Lighthouse, median of 5 runs); compared with the static-import baseline.

### 4.3 DOM mirror (84, A)

- **Problem:** the canvas has no content for screen readers, no fast LCP element, and nothing at all when WebGL fails.
- **Evidence:** WCAG 2.2 SC 1.1.1 and 2.1.1 (Level A). MDN: canvas is not exposed to accessibility tools and needs alternative content. Zong et al. 2022: the screen reader experience needs three dimensions, structure / navigation / description; 13 participants. Lundgard & Satyanarayan 2022: a 4-level model of descriptive content. Kim et al. 2021, Elavsky et al. 2022 (Chartability): evaluation frameworks.
- **File:** `apps/web/components/GalaxyOutline.tsx` (Server Component), used in `apps/web/app/galaxy/[username]/page.tsx`.
- **Steps:**
  1. Render on the server: an `<h1>` with the user's name, a summary paragraph (Lundgard's levels 1–3: structure, statistics, trends), then a `<ul>` of repos grouped by language; each repo is a real `<button>`.
  2. On desktop, this is the side panel; activating a `<button>` → writes `selectedRepoId` to Zustand → the camera flies to the planet. The keyboard (Tab/Enter) works for free because it is standard HTML.
  3. The `<canvas>` gets `aria-hidden="true"`; it does not grab focus on its own.
  4. An `aria-live="polite"` region announces the currently selected planet.
  5. Check manually with Chartability before release.
- **Expected benefit:** one component solves three things (a11y, LCP text, fallback when there is no WebGL) and SEO as well. **Estimated impact**: the LCP element is text in the HTML → LCP is approximately FCP.
- **Risks / trade-offs:** 1,000 repos = 1,000 buttons in the DOM. Limit the display to the top N by stars + "Show all" (render the rest on click). Larger HTML increases the shell size.
- **Benchmark:** whether the LCP element is text (Lighthouse); HTML size; manual testing with VoiceOver/NVDA: how many actions it takes to find the most-starred repo using only the keyboard.

### 4.4 Transient state (83, A)

- **Problem:** state that changes 60 times/second (camera, hover, animation progress) will re-render the UI every frame if it goes through React.
- **Evidence:** R3F "Performance pitfalls": no `setState` in `useFrame` or fast events; mutate refs; use delta; read the store with `getState()` instead of binding reactively. Zustand README: `subscribe` lets you bind to a slice of state without re-rendering.
- **File:** `apps/web/stores/galaxyStore.ts`, `apps/web/components/GalaxyCanvas.tsx`, `apps/web/hooks/`.
- **Steps:**
  1. Split the store into two groups by naming convention: discrete state (`selectedRepoId`, `filters`, `quality`) — the UI subscribes with selectors; continuous state (`cameraTarget`, `hoveredIndex`) — read only with `useGalaxyStore.getState()` inside `useFrame`.
  2. The planets are one `InstancedMesh`; positions are written straight into `instanceMatrix` through a ref. R3F docs: keep draw calls under a few hundred, 1,000 at most.
  3. Do not create new `Vector3`/`Matrix4` objects in `useFrame`; preallocate them outside the loop.
  4. Wrap heavy scene transitions in `startTransition`.
- **Expected benefit:** no figures from sources. **Estimated impact**: 0 React commits per frame at rest.
- **Risks / trade-offs:** the two ways of reading the store are easy to mix up; a convention + review is needed. State read with `getState()` does not update the UI by itself — that is intentional.
- **Benchmark:** React Profiler: number of commits during 10 s of orbiting (target 0); frame time p50/p95/p99 with 100 / 1,000 / 5,000 instances, on desktop and at 4x CPU throttle.

### 4.5 OG image with `next/og` (83, A)

- **Problem:** a preview image when sharing, for $0.
- **Evidence:** Next.js docs `ImageResponse`; Vercel docs: `@vercel/og` adds the headers for CDN caching automatically; Vercel blog 2022 (self-reported): P99 TTFB 4.96 s → 0.99 s versus Chromium.
- **File:** `apps/web/app/api/og/[username]/route.tsx` (keeps the URL from the spec) or `apps/web/app/galaxy/[username]/opengraph-image.tsx`. Choose the Route Handler because the spec has already fixed `/api/og/:username`; reference it from `generateMetadata`.
- **Steps:**
  1. Fetch the normalized data through the same cached function as the page.
  2. Run the seeded layout function from `packages/galaxy-engine`, project it down to 2D, and draw the top ~150 planets with `<svg><circle/></svg>` + the user's name + 3 numbers. Cap the node count so Satori stays fast (**Estimated**).
  3. A single `ttf` font, read at module scope; keep the total bundle < 500KB.
  4. Set `Cache-Control` with a long `s-maxage` + SWR; add `Allow: /api/og/*` to `robots.txt` (a recommendation from the Vercel docs).
  5. Validate `username` against GitHub's username regex before doing anything else (trust boundary).
- **Expected benefit:** per Vercel: ~800 ms on average per image on a MISS; a HIT is served from the CDN.
- **Risks / trade-offs:** the image is a stylized 2D rendition, **not** a screenshot of the 3D scene. Satori only has flexbox + a subset of CSS, no `display: grid`. Tailwind classes cannot be used directly (Tailwind support is Experimental per the Vercel docs). Generating images costs Active CPU (Hobby: 4 CPU-hrs/month) → long caching is mandatory.
- **Benchmark:** image generation time p50/p95/p99 on a MISS with 10 / 100 / 1,000 repos; PNG size; HIT rate; check with the debuggers of the sharing platforms.

### 4.6 `prefers-reduced-motion` + Pause (82, A)

- **Problem:** the galaxy rotates on its own indefinitely; the fly-through is a form of scale/pan — exactly the kind that triggers vestibular disorders according to MDN.
- **Evidence:** WCAG 2.2 SC 2.2.2 (A): motion that starts automatically and lasts > 5 s must have a pause/stop/hide mechanism. SC 2.3.3 (AAA): interaction-triggered animation must be possible to turn off. MDN: the media feature is baseline since 01/2020.
- **File:** `apps/web/hooks/useReducedMotion.ts`, `apps/web/components/GalaxyCanvas.tsx`, `apps/web/components/MotionToggle.tsx`.
- **Steps:**
  1. `matchMedia('(prefers-reduced-motion: reduce)')` + listen for `change` → `motion: 'full' | 'reduced'` in the store; the user can override it with an always-visible Pause button.
  2. When `reduced`: turn off auto-rotate and orbits, the camera "cuts" instead of flying, `frameloop="demand"` + `invalidate()` on interaction.
  3. No flashing effects > 3 times/second (SC 2.3.1).
- **Expected benefit:** Level A compliance. Secondary: `demand` mode reduces battery consumption (R3F docs, no figures).
- **Risks / trade-offs:** both render paths (continuous / on demand) must be tested.
- **Benchmark:** Playwright with `reducedMotion: 'reduce'`: count the frames rendered in 5 s without interaction (target 0).

### 4.7 Server normalize, layout is a seeded pure function (81, A)

- **Problem:** where to compute so that the payload is small, cacheable, and reusable by OG + the 2D fallback.
- **Evidence:** web.dev: a Worker is for reducing risk and has communication overhead; the long task threshold is 50 ms. Vercel: response 4.5 MB, CDN cache 10 MB. Next.js: a pure function can run in both prerender and the client.
- **File:** `packages/github-sdk` (fetch), `packages/galaxy-schema` (types + validation), `packages/galaxy-engine/src/layout.ts` (the function `layout(data, seed) → Float32Array`), called from `GalaxyCanvas.tsx`, `GalaxyMap2D.tsx`, `api/og/[username]/route.tsx`.
- **Steps:**
  1. Server: call GitHub, normalize, return compact JSON (do not send positions).
  2. `layout()` is pure, with no dependency on DOM/three, seed = hash of the username → the same input gives the same output everywhere.
  3. The client calls `layout()` once in `useMemo` and writes straight into the typed array of the `InstancedMesh`.
  4. Put `performance.mark` around `layout()`; only if it is > 50 ms at 4x CPU throttle with 1,000 repos move to a Worker (Next.js/Turbopack bundles `new Worker(new URL(...))` out of the box), passing `Float32Array.buffer` as a transferable.
- **Expected benefit:** the payload contains no coordinates; changing the layout algorithm does not invalidate the data cache. **Estimated impact** on time.
- **Risks / trade-offs:** the layout must be strictly deterministic (no `Math.random()`, no dependence on object key order) — caught by a snapshot test. If the layout later becomes force-directed/N-body, the conclusion "the main thread is enough" stops holding; measure again.
- **Benchmark:** `layout()` time p50/p95 with 100 / 1,000 / 5,000 repos, on desktop and at 4x/6x throttle; number of long tasks; JSON size raw / Brotli.

### 4.8 RUM (80, A)

- **Problem:** the KPIs "60 FPS" and "< 1 s" only mean something when measured on real users' devices, at p75.
- **Evidence:** Next.js `useReportWebVitals` (TTFB, FCP, LCP, CLS, INP); web-vitals recommends `sendBeacon` and flushing on `visibilitychange`; web.dev: evaluate at p75, split mobile/desktop; LoAF is Chromium 123+ only.
- **File:** `apps/web/components/WebVitals.tsx` (client, imported into `app/layout.tsx`), `apps/web/hooks/useFrameStats.ts`, `apps/web/app/api/rum/route.ts`.
- **Steps:**
  1. `useReportWebVitals(cb)` with a `cb` that has a stable reference (the docs warn of duplicates if the reference changes).
  2. `useFrameStats`: accumulate the `useFrame` delta into a fixed histogram (for example buckets ≤ 16.7 / ≤ 33 / ≤ 50 / > 50 ms), with no per-frame allocation.
  3. Custom metric `time-to-first-planet`: `performance.mark` at the first frame that has instances.
  4. On `visibilitychange → hidden`: `sendBeacon` one aggregated record (CWV + histogram + TTFP + device type + repo count). Sample 10–25%.
  5. `/api/rum`: validate size and types, increment the histogram counters (Upstash Redis `HINCRBY`). Do not store IPs, raw user agents or usernames.
- **Expected benefit:** does not improve performance directly; makes it possible to check the KPIs.
- **Risks / trade-offs:** each beacon is one invocation (Hobby: 1,000,000/month) → sampling is required. `onCLS` is Chromium only. The endpoint is public, so it can be spammed → rate limit + body size limit.
- **Benchmark:** it is itself the measuring tool. Check the overhead: frame time with/without `useFrameStats`.

### 4.9 Minimal guardrails (tier B/C — not in the recommend group, but cheap)

- **Byte budget on CI** (`.github/workflows/ci.yml`): after `next build`, fail if the gzip JS of the `/galaxy/[username]` route (excluding the canvas chunk) or the canvas chunk exceeds a threshold. The threshold is set to the week 1 measurement plus 10%. Deterministic, not flaky.
- **Lighthouse CI**: `numberOfRuns: 5`, take the median, only `warn` for timing metrics. Reason: free runners vary (Lighthouse docs).
- **Vitest snapshot** for `layout()` (`packages/galaxy-engine/src/layout.test.ts`): catches every accidental change to the galaxy's shape without needing a GPU.
- **Playwright smoke** (`apps/web/e2e/galaxy.spec.ts`): the page loads, there are no console errors, the DOM mirror has N items, the canvas is not blank. No pixel-diff. Headless WebGL on CI needs an explicit SwiftShader flag (the exact flag for the current Chrome version is **Not verified**); if a context cannot be created, test the fallback branch — that still has value.
- **2D fallback** (`apps/web/components/GalaxyMap2D.tsx`): SVG from `layout()`, used as the `fallback` of the R3F `<Canvas>`, inside the error boundary, and as the body of the OG image. Detection: `getContext('webgl2') ?? getContext('webgl')` returns `null`, additionally try `failIfMajorPerformanceCaveat: true` to push machines without a GPU to 2D; listen for `webglcontextlost`.

---

## 5. Benchmark plan

### 5.1 Redefining the KPIs (proposal)

"Cached galaxy load < 1 s" → split into three metrics, all at p75 the way CWV computes it:

| Metric | Definition | Desktop target | Mid-range mobile target |
|---|---|---|---|
| LCP | Standard Web Vitals; the element is the text of the shell / DOM mirror | ≤ 1.0 s on a CDN HIT (**Estimated target**) | ≤ 2.5 s (CWV's good threshold) |
| TTFP (time-to-first-planet) | `navigationStart` → first frame that has instances | ≤ 1.0 s on a repeat visit, JS already cached (**Estimated target**) | ≤ 3 s (**Estimated target**; RAIL allows interactive ≤ 5 s on slow 3G) |
| INP | Standard Web Vitals | ≤ 200 ms | ≤ 200 ms |
| CLS | Standard Web Vitals | ≤ 0.1 (practical target: 0) | ≤ 0.1 |
| Frame time | Histogram from `useFrame` | p95 ≤ 16.7 ms | p95 ≤ 33 ms, with adaptive DPR |

The 1.0 s mark comes from the "keeping the flow of thought" limit (Nielsen 1993, citing Miller 1968 and Card et al. 1991). A TTFP ≤ 1 s target for a first visit on mobile is unrealistic with a few hundred kB of 3D JS; it should not be committed to.

### 5.2 Variants

| Variant | Description |
|---|---|
| Baseline | Canvas imported statically in a client page; data fetched on the client, no cache; layout on the main thread |
| A | Baseline + static shell + lazy canvas (4.2) + DOM mirror (4.3) |
| B | A + CDN cache (4.1) |
| C | B + Worker for layout + transferable (2.2) — only run if a long task is measured |
| D | B + columnar JSON versus array-of-objects JSON; optionally versus binary |

### 5.3 Metrics and how to measure them

| Metric | Tool | Notes |
|---|---|---|
| TTFB p50/p95/p99 (HIT / MISS / STALE) | `curl -w` repeated 100 times / region; `x-vercel-cache` header | On a real preview deployment, not localhost |
| LCP, CLS, TBT | Lighthouse, 5 runs, take the median | Default desktop and mobile presets (simulated throttling) |
| INP | RUM (4.8); lab: Playwright click scenario + CDP 4x CPU throttle | Lighthouse cannot measure INP (web.dev) |
| JS kB (gzip/Brotli) per route and per chunk | Next.js bundle analyzer; file sizes in `.next` | Record separately: shell, canvas chunk |
| TTFP | `performance.measure`, read back by Playwright; 20 runs per configuration | Cold (empty cache) and warm |
| Frame time p50/p95/p99 | `useFrameStats`; Chrome tracing for cross-checking | 100 / 1,000 / 5,000 repos |
| `layout()` time | `performance.measure`; Vitest bench | Throttle 1x / 4x / 6x |
| Payload size | `curl` with `Accept-Encoding: br` and uncompressed | 10 / 100 / 1,000 repos |
| OG generation time on a MISS | `curl -w`, 50 different usernames | p50/p95/p99 |

### 5.4 Devices

- Desktop: dev machine, Chrome stable, no throttling; plus one run at 4x CPU.
- Mid-range mobile: a real Android device via `chrome://inspect` if available; otherwise, Chrome DevTools/CDP: 4x CPU slowdown + "Slow 4G" network. State clearly that this is emulation.
- Firefox and Safari: run the smoke test + measure TTFP (no LoAF, no `onCLS`).

### 5.5 Acceptance criteria

- A versus Baseline: the route's JS before the canvas decreases; LCP does not increase; CLS = 0.
- B versus A: TTFB p95 on a HIT is clearly lower than on a MISS; the HIT rate after warm-up is recorded as the baseline.
- C is only merged if it eliminates at least one measured long task > 50 ms.
- D: only change the format if the size after Brotli drops significantly (set the threshold once baseline figures exist).

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. CORE: CORE2023 via portal.core.edu.au, 2026-12-22.

### Papers

1. **Online Controlled Experiments at Large Scale**
   - Authors: Ron Kohavi, Alex Deng, Brian Frasca, Toby Walker, Ya Xu, Nils Pohlmann
   - Year: 2013 · Venue: KDD · CORE: A* · Citations: 454
   - DOI: 10.1145/2487575.2488217 · URL: https://ai.stanford.edu/~ronnyk/2013%20controlledExperimentsAtScale.pdf
   - Official GitHub: N/A · Benchmark: slowdown experiment on Bing (10% of users +100 ms, 10% +250 ms, 2 weeks)
   - Key contribution: every 100 ms of improvement corresponds to 0.6% of revenue.

2. **Demystifying Page Load Performance with WProf**
   - Authors: Xiao Sophia Wang, Aruna Balasubramanian, Arvind Krishnamurthy, David Wetherall
   - Year: 2013 · Venue: NSDI '13, pp. 473–485 · CORE: "National: USA" · Citations: Not verified
   - DOI: N/A (USENIX) · URL: https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/wang_xiao
   - Official GitHub: Not verified · Benchmark: 350 pages
   - Key contribution: computation up to 35% of the critical path; synchronous JS blocks parsing; caching does not reduce PLT proportionally.

3. **Polaris: Faster Page Loads Using Fine-grained Dependency Tracking**
   - Authors: Ravi Netravali, Ameesh Goyal, James Mickens, Hari Balakrishnan
   - Year: 2016 · Venue: NSDI '16 · CORE: "National: USA" · Citations: Not verified
   - DOI: N/A (USENIX) · URL: https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/netravali
   - Official GitHub: Not verified · Benchmark: 200 pages
   - Key contribution: PLT reduced 34% median, 59% p95.

4. **Vroom: Accelerating the Mobile Web with Server-Aided Dependency Resolution**
   - Authors: Vaspol Ruamviboonsuk, Ravi Netravali, Muhammed Uluyol, Harsha V. Madhyastha
   - Year: 2017 · Venue: SIGCOMM · CORE: A* · Citations: 62
   - DOI: 10.1145/3098822.3098851 · URL: https://doi.org/10.1145/3098822.3098851
   - Official GitHub: Not verified · Benchmark: Not verified
   - Key contribution: Not verified beyond the title (full text not read).

5. **Impact of response latency on user behavior in web search**
   - Authors: Ioannis Arapakis, Xiao Bai, B. Barla Cambazoglu
   - Year: 2014 · Venue: SIGIR · CORE: A* · Citations: 177
   - DOI: 10.1145/2600428.2609627 · URL: https://dl.acm.org/doi/10.1145/2600428.2609627 (403 on access)
   - Official GitHub: N/A · Benchmark: Not verified · Key contribution: Not verified.

6. **Response time in man-computer conversational transactions**
   - Authors: Robert B. Miller
   - Year: 1968 (per NN/g; Semantic Scholar wrongly records 1899) · Venue: AFIPS Fall Joint Computer Conference · CORE: Not verified · Citations: 1151
   - DOI: 10.1145/1476589.1476628 · URL: https://doi.org/10.1145/1476589.1476628
   - Official GitHub: N/A · Benchmark: N/A · Key contribution: origin of the response time thresholds (via Nielsen; the original was not read).

7. **The information visualizer, an information workspace**
   - Authors: Stuart K. Card, George G. Robertson, Jock D. Mackinlay
   - Year: 1991 · Venue: CHI · CORE: Not verified · Citations: 896
   - DOI: 10.1145/108844.108874 · URL: https://doi.org/10.1145/108844.108874
   - Official GitHub: N/A · Benchmark: N/A · Key contribution: as in item 6 (via Nielsen; the original was not read).

8. **Brotli: A General-Purpose Data Compressor**
   - Authors: Jyrki Alakuijala, Andrea Farruggia, Paolo Ferragina, Eugene Kliuchnikov, Robert Obryk, Zoltan Szabadka, Lode Vandevenne
   - Year: 2018 (Semantic Scholar; the DBLP key suggests 2019) · Venue: ACM Transactions on Information Systems · CORE: N/A (journal) · Citations: 93
   - DOI: 10.1145/3231935 · URL: https://doi.org/10.1145/3231935
   - Official GitHub: Not verified · Benchmark: Not verified (full text not read)
   - Key contribution: describes the Brotli compression format. The full title is taken from general knowledge; Semantic Scholar only records "Brotli".

9. **Rich Screen Reader Experiences for Accessible Data Visualization**
   - Authors: Jonathan Zong, Crystal Lee, Alan Lundgard, JiWoong Jang, Daniel Hajas, Arvind Satyanarayan
   - Year: 2022 · Venue: Computer Graphics Forum (Proc. EuroVis) · CORE: EuroVis B · Citations: 128
   - DOI: 10.1111/cgf.14519 · URL: https://arxiv.org/abs/2205.04917
   - Official GitHub: Not verified · Benchmark: mixed-methods study with 13 blind / low-vision people
   - Key contribution: three design dimensions: structure, navigation, description.

10. **Accessible Visualization via Natural Language Descriptions: A Four-Level Model of Semantic Content**
    - Authors: Alan Lundgard, Arvind Satyanarayan
    - Year: 2022 · Venue: IEEE TVCG (Proc. InfoVis / IEEE VIS) · CORE: IEEE VIS A · Citations: Not verified
    - DOI: 10.1109/TVCG.2021.3114770 · URL: https://arxiv.org/abs/2110.04406
    - Official GitHub: Not verified · Benchmark: 2,147 sentences; 30 blind + 90 sighted people
    - Key contribution: a 4-level model of the semantic content of descriptions.

11. **Accessible Visualization: Design Space, Opportunities, and Challenges**
    - Authors: Nam Wook Kim, Shakila Cherise Joyner, Amalia Riegelhuth, Yea-Seul Kim
    - Year: 2021 · Venue: Computer Graphics Forum · CORE: N/A (journal; EuroVis B if counted by the conference) · Citations: 162
    - DOI: 10.1111/cgf.14298 · URL: https://doi.org/10.1111/cgf.14298
    - Official GitHub: N/A · Benchmark: Not verified · Key contribution: Not verified beyond the title.

12. **How accessible is my visualization? Evaluating visualization accessibility with Chartability**
    - Authors: Frank Elavsky, Cynthia Bennett, Dominik Moritz
    - Year: 2022 · Venue: Computer Graphics Forum · CORE: N/A (journal; EuroVis B) · Citations: 89
    - DOI: 10.1111/cgf.14522 · URL: https://doi.org/10.1111/cgf.14522
    - Official GitHub: Not verified · Benchmark: Not verified · Key contribution: a set of heuristics for evaluating the accessibility of visualizations (per the title).

13. **The Use of Change Point Detection to Identify Software Performance Regressions in a Continuous Integration System**
    - Authors: David Daly, William Brown, Henrik Ingo, Jim O'Leary, David Bradford
    - Year: 2020 · Venue: ICPE · CORE: B · Citations: 49
    - DOI: 10.1145/3358960.3375791 · URL: https://arxiv.org/abs/2003.00584
    - Official GitHub: Not verified · Benchmark: MongoDB's CI system (per general knowledge; full text not read in this session)
    - Key contribution: change point detection in place of fixed thresholds on noisy performance data.

14. **A Survey of JSON-compatible Binary Serialization Specifications**
    - Authors: Juan Cruz Viotti, Mital Kinderkhedia
    - Year: 2022 · Venue: arXiv preprint (cs.DB), not peer-reviewed · CORE: N/A · Citations: Not verified
    - DOI: 10.48550/arXiv.2201.02089 · URL: https://arxiv.org/abs/2201.02089
    - Official GitHub: Not verified · Benchmark: N/A (survey) · Key contribution: compares schema-driven and schema-less formats.

### Official documentation

- Next.js (16.5): Lazy Loading — https://nextjs.org/docs/app/guides/lazy-loading · Caching — https://nextjs.org/docs/app/getting-started/caching · ImageResponse — https://nextjs.org/docs/app/api-reference/functions/image-response · opengraph-image — https://nextjs.org/docs/app/api-reference/file-conventions/metadata/opengraph-image · useReportWebVitals — https://nextjs.org/docs/app/api-reference/functions/use-report-web-vitals · optimizePackageImports — https://nextjs.org/docs/app/api-reference/config/next-config-js/optimizePackageImports · Blog — https://nextjs.org/blog
- Vercel: CDN Cache — https://vercel.com/docs/caching/cdn-cache · Functions Limits — https://vercel.com/docs/functions/limitations · Hobby — https://vercel.com/docs/plans/hobby · Fair use — https://vercel.com/docs/limits/fair-use-guidelines · Compression — https://vercel.com/docs/how-vercel-cdn-works/compression · OG Image Generation — https://vercel.com/docs/og-image-generation · Speed Insights pricing — https://vercel.com/docs/speed-insights/limits-and-pricing · Blob pricing — https://vercel.com/docs/vercel-blob/usage-and-pricing · Blog OG (2022) — https://vercel.com/blog/introducing-vercel-og-image-generation-fast-dynamic-social-card-images
- React Three Fiber: Pitfalls — https://r3f.docs.pmnd.rs/advanced/pitfalls · Scaling performance — https://r3f.docs.pmnd.rs/advanced/scaling-performance · Canvas — https://r3f.docs.pmnd.rs/api/canvas
- Zustand README — https://github.com/pmndrs/zustand
- TanStack Query, Important defaults — https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults
- web.dev: Web Vitals — https://web.dev/articles/vitals · RAIL — https://web.dev/articles/rail · Business impact — https://web.dev/case-studies/vitals-business-impact · Off main thread — https://web.dev/articles/off-main-thread · Optimize long tasks — https://web.dev/articles/optimize-long-tasks · Code splitting — https://web.dev/articles/reduce-javascript-payloads-with-code-splitting
- Chrome: Long Animation Frames — https://developer.chrome.com/docs/web-platform/long-animation-frames
- HTTP Archive Web Almanac 2025: Performance — https://almanac.httparchive.org/en/2025/performance · Page Weight — https://almanac.httparchive.org/en/2025/page-weight
- W3C: WCAG 2.2 — https://www.w3.org/TR/WCAG22/
- MDN: `<canvas>` — https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/canvas · getContext — https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/getContext · WebGL best practices — https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices · Transferable objects — https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects · prefers-reduced-motion — https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- Playwright: Visual comparisons — https://playwright.dev/docs/test-snapshots
- Lighthouse: variability — https://github.com/GoogleChrome/lighthouse/blob/main/docs/variability.md · Lighthouse CI — https://github.com/GoogleChrome/lighthouse-ci
- web-vitals — https://github.com/GoogleChrome/web-vitals
- react-three-a11y — https://github.com/pmndrs/react-three-a11y
- NN/g: Response Times — https://www.nngroup.com/articles/response-times-3-important-limits/
- Size measurement tool: https://bundlejs.com (API `deno.bundlejs.com`)

### Not verified (summary)

- Citation count: WProf, Polaris, Lundgard & Satyanarayan, Viotti & Kinderkhedia (Semantic Scholar returned 429).
- CORE rank of CHI and AFIPS.
- Detailed content of Vroom, Arapakis et al., Kim et al., Elavsky et al., Daly et al., Brotli (only the metadata was verified).
- Official code repository of every paper.
- Size of `@react-three/drei`; composition of the 259 kB figure for `@react-three/fiber`.
- The non-commercial clause of Vercel Hobby.
- Current status of Chrome's removal of the SwiftShader fallback and the flag needed for headless CI (seen only through search results).
- Interaction between a manual `Cache-Control` and Cache Components in a Route Handler.
- Version / maintenance status of `@react-three/a11y`.
- Every figure marked "Estimated" in this document.
