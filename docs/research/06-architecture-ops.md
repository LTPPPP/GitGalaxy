# 06 — Software Architecture, Maintainability, Testing & Operations

> Scope: research agent 6/6 for GitGalaxy (greenfield repo, solo dev, 30-day MVP, $0/month).
> Lookup date: 2026-12-22. Citation counts are taken from the **Semantic Scholar Graph API** (as of 2026-12-22); Google Scholar was **not** consulted. CORE ranks are taken from `portal.core.edu.au` (source CORE2023). CORE does not rank journals/magazines, so journals are marked `N/A`.
> Convention: every figure that does not come from a source that was read is marked **"Estimated impact"**. Any field that could not be verified is marked **"Not verified"**.
> Scoring scale (0–100): Scientific credibility 20 (SC) · Experimental evidence 20 (EE) · Production adoption 15 (PA) · Performance improvement 15 (PI) · Compatibility 15 (CO) · Implementation complexity 10 (IC, simple = high) · Maintenance cost 5 (MC, low = high). Tier: S 90–100, A 80–89, B 70–79, C <70. Only S/A are recommended.

---

## 1. Problems

| # | Problem | Question to answer |
|---|---|---|
| P1 | Modular monolith in a monorepo, no microservices | Is there empirical evidence in favor? Are a monorepo + build cache worth it at solo scale? |
| P2 | Package boundaries so `@gitgalaxy/engine` is usable outside the website | Which dependency rule, enforced with what, and where does the planned structure violate it? |
| P3 | Data contract GitHub → schema → engine | Where to validate, how to version the cached payload, how much does the type system reduce bugs? |
| P4 | Testing for a deterministic generator + WebGL UI | PBT, golden, mutation, pyramid/trophy, flaky tests, CI |
| P5 | Operating serverless at $0 | Edge vs Node, cold start, observability, SLO, protecting the GitHub token, abuse, OSS health |
| P6 | When Postgres/queue/background jobs are needed | Time Machine snapshots and the `/api/explore` gallery |

---

## 2. Candidate methods (comparison tables per problem)

The Score column gives the total; the `SC/EE/PA/PI/CO/IC/MC` breakdown is on the line below each table.

### P1 — Monolith vs microservices, monorepo, build caching

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result (read from the source) | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **1a. Modular monolith, 1 deployable (Next.js Route Handlers)** | Ghemawat et al., "Towards Modern Development of Cloud Applications" | HotOS '23 | 2023 | A | 27 | App with 11 microservices, 10 000 QPS: prototype 28 cores / 2.66 ms median vs baseline 78 cores / 5.47 ms; co-locating all 11 components in 1 process: 9 cores / 0.38 ms. Abstract: latency up to 15×, cost up to 9× | Low | Yes (Service Weaver OSS; Vercel = 1 deployable) | **90** | **S** |
| ↳ supplementary evidence | Blinowski, Ojdowska, Przybyłek, "Monolithic vs. Microservice Architecture: A Performance and Scalability Evaluation" | IEEE Access | 2022 | N/A (journal) | 257 | Abstract: (1) on 1 machine, the monolith is faster than the microservice version; (3) vertical scaling is more cost-effective than horizontal on Azure; (4) scaling out beyond a threshold degrades performance | — | — | — | — |
| ↳ case study | Segment/Twilio, "Goodbye Microservices" (A. Noonan) | Engineering blog | 2018 | N/A | N/A | 140+ services → 1 service; shared library improvements: 32 (microservices era) → 46 (1 year after the monolith). Trade-off: worse fault isolation, less effective in-memory cache | — | — | — | — |
| ↳ case study | Shopify, "Deconstructing the Monolith" (K. Westeinde) | Engineering blog | 2019 | N/A | N/A | Chose a modular monolith over microservices; enforces boundaries with the internal tool Wedge in CI. No performance measurements published | — | — | — | — |
| ↳ case study | Prime Video, "Scaling up the Prime Video audio/video monitoring service and reducing costs by 90%" (M. Kolny) | Engineering blog | 2023 | N/A | N/A | Infrastructure cost down >90% when consolidated into 1 ECS task — **read only via InfoQ, the original page redirects: "Not verified" from the original source** | — | — | — | — |
| **1b. Monorepo (pnpm workspace)** | Potvin & Levenberg, "Why Google stores billions of lines of code in a single repository" | CACM | 2016 | N/A (journal) | 199 | Qualitative description at Google scale; no measurements applicable to a solo repo | Low | Yes | **81** | **A** |
| ↳ | Jaspan et al., "Advantages and Disadvantages of a Monolithic Repository: A Case Study at Google" | ICSE-SEIP '18 | 2018 | A* (ICSE; the SEIP track is not ranked separately) | 33 | Survey + tool logs: the main advantages are codebase visibility and centralized dependency management; multi-repo is better for toolchain flexibility, access control, stability | — | — | — | — |
| ↳ | Brito, Terra, Valente, "Monorepos: A Multivocal Literature Review" | VEM workshop (arXiv 1810.09477) | 2018 | Not verified | 9 | Benefits: simple dependencies, coordinated changes, easy refactoring. Challenges: code health, complexity, tooling investment. Mostly grey literature | — | — | — | — |
| 1c. Turborepo task cache + `--affected` + Vercel Remote Cache | Turborepo docs; Vercel Remote Caching docs | Official docs | 2026 | N/A | N/A | No independent benchmark. Docs: a cache hit restores `outputs` + replays logs; Remote Cache is free on every plan, Hobby fair-use 100 GB upload/month, 100 requests/minute, artifacts expire after 7 days. The docs themselves warn that the cache can be slower than actually running for very fast tasks | Low–Medium | Yes | **70** | **B** |
| ↳ indirect evidence | Memon et al., "Taming Google-Scale Continuous Testing" | ICSE-SEIP '17 | 2017 | A* (ICSE) | 265 | Only the metadata was verified; the figures in the paper are "Not verified" | — | — | — | — |
| 1d. Microservices (separate API, separate worker) | Ghemawat C1–C5; Blinowski | — | — | — | — | See 1a: more expensive and slower at small scale; C2 cites a study of >100 catastrophic failures in 8 systems: 2/3 caused by interactions between multiple versions | High | Yes | **47** | **C** |
| 1e. Polyrepo (engine split into its own repo from the start) | Jaspan et al. | ICSE-SEIP '18 | 2018 | A* | 33 | The multi-repo benefits (access control, separate toolchain) do not apply to a solo dev | Medium | Yes | **55** | **C** |

Breakdown: 1a 16/16/15/13/15/10/5 · 1b 17/14/15/8/15/8/4 · 1c 10/9/13/11/15/8/4 · 1d 14/12/13/5/2/1/0 · 1e 13/10/13/5/6/5/3.

### P2 — Package boundaries, coupling

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **2a. Functional core / imperative shell + ports-and-adapters dependency rule** (pure engine core, no React/Three/network; the renderer is an adapter) | Parnas, "On the criteria to be used in decomposing systems into modules" | CACM | 1972 | N/A (journal) | 5221 | A design argument (information hiding), not an experiment | Low | Yes | **83** | **A** |
| ↳ | Cockburn, "Hexagonal (Ports & Adapters) Architecture" | HaT Technical Report 2005.02 | 2005 | N/A | Not verified | A pattern, no measurements | — | — | — | — |
| ↳ empirical | Mo, Cai, Kazman, Xiao, Feng, "Architecture Anti-Patterns: Automatically Detectable Violations of Design Principles" | IEEE TSE | 2019 (DOI) / 2021 (issue) | N/A (journal) | 77 | 19 large projects: files involved in anti-patterns are more error-prone and change-prone; the more anti-patterns, the worse; **Unstable Interface** and **Crossing** contribute the most | — | — | — | — |
| ↳ empirical | Le, Link, Shahbazian, Medvidović, "An Empirical Study of Architectural Decay in Open-Source Software" | ICSA '18 | 2018 | A | 98 | 421 versions of 8 OSS systems: architectural smells are associated with implementation issues and commits that take more maintenance effort | — | — | — | — |
| ↳ empirical | MacCormack & Sturtevant, "Technical debt and system architecture: The impact of coupling on defect-related activity" | Journal of Systems and Software | 2016 | N/A (journal) | 50 | Abstract/figures: **Not verified** (ScienceDirect 403) | — | — | — | — |
| 2b. Boundary lint with a tool (dependency-cruiser `forbidden` rules in CI) | dependency-cruiser README (MIT); Shopify Wedge | OSS tool / blog | — | N/A | N/A | No measurements; Shopify uses a similar approach in CI | Low | Yes | **72** | **B** |
| 2c. `turbo boundaries` (tags allow/deny) | Turborepo docs | Official docs | 2026 | N/A | N/A | The docs explicitly say "experimental" | Low | **Not yet** (experimental) | **62** | **C** |
| 2d. Full Clean/Hexagonal in every package (interfaces for everything, DI container) | Cockburn 2005 | Tech report | 2005 | N/A | — | No evidence of benefit at 1-dev scale; Mo et al. show that unstable interfaces are the largest source of bugs → adding interfaces early adds risk | High | Yes | **52** | **C** |

Breakdown: 2a 18/15/13/9/15/8/5 · 2b 12/11/13/8/15/9/4 · 2c 10/7/9/8/15/9/4 · 2d 14/8/12/5/8/3/2.

### P3 — Data contract, validation, versioning

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **3a. TypeScript `strict` + schema-first runtime validation (Zod, `z.infer`) at the trust boundary** | Gao, Bird, Barr, "To Type or Not to Type: Quantifying Detectable Bugs in JavaScript" | ICSE '17 | 2017 | A* | 101 | 400 public bugs: Flow catches 59, TypeScript 58 → ~15% (95% CI: 11.5–18.5%). A conservative estimate because the bugs had already passed tests + review | Low | Yes | **85** | **A** |
| ↳ counter-evidence | Ray et al., "A large scale study of programming languages and code quality in GitHub" | FSE '14 | 2014 | A* | 535 | Partly refuted by the reproduction below | — | — | — | — |
| ↳ counter-evidence | Berger et al., "On the Impact of Programming Languages on Code Quality: A Reproduction Study" | ACM TOPLAS | 2019 | N/A (journal) | 77 | Reanalysis: the number of languages associated with defects drops from 11 to 4, effect size "exceedingly small" → the benefit of the type system should not be overstated | — | — | — | — |
| ↳ security standard | OWASP API Security Top 10 2023 — API10:2023 Unsafe Consumption of APIs | OWASP | 2023 | N/A | N/A | Industry standard, no measurements | — | — | — | — |
| **3b. `schemaVersion` in the cache key + validate on read, fail = cache miss** | Ghemawat et al. (C2, atomic rollout) | HotOS '23 | 2023 | A | 27 | The paper cites a study of >100 catastrophic failures / 8 systems: 2/3 caused by cross-version interactions. An old cached payload read by a new deploy is exactly a cross-version interaction | Very low | Yes | **81** | **A** |
| 3c. Valibot instead of Zod | Valibot docs | — | — | N/A | N/A | **Not verified** (docs not fetched in this session) | Low | Yes | **74** | **B** |
| 3d. Hand-written JSON Schema + separate validator | JSON Schema; Zod docs (`z.toJSONSchema()`, Zod 4) | Official docs | 2026 | N/A | N/A | Zod 4 converts to JSON Schema natively → no need to hand-write 2 sources | Medium | Yes | **68** | **C** |

Breakdown: 3a 17/15/15/10/15/9/4 · 3b 14/12/14/11/15/10/5 · 3c 12/10/13/10/15/9/5 · 3d 13/9/14/8/13/7/4.

### P4 — Testing & CI

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **4a. Property-based testing (fast-check) for the generator/algorithms** | Claessen & Hughes, "QuickCheck: a lightweight tool for random testing of Haskell programs" | ICFP '00 | 2000 | A | 1637 | The paper introduces the tool, with no defect rate comparison | Medium | Yes | **84** | **A** |
| ↳ | Goldstein, Cutler, Dickstein, Pierce, Head, "Property-Based Testing in Practice" | ICSE '24 | 2024 | A* | 66 | 30 interviews at Jane Street: PBT is most valuable for complex code; the hardest parts are writing properties + generators and evaluating test effectiveness. Qualitative | — | — | — | — |
| ↳ tool | fast-check docs | Official docs | 2026 | N/A | N/A | Shrinking, replay by seed, runs in Vitest | — | — | — | — |
| **4b. Pyramid skewed toward unit tests on the pure core; Playwright E2E smoke only; no WebGL pixel-diff in CI** | Romano et al., "An Empirical Analysis of UI-Based Flaky Tests" | ICSE '21 | 2021 | A* | 66 | 235 flaky UI tests / 62 projects: Async Wait 45.1% (web 52.0% vs mobile 32.5%), Environment 18.7%, Test Runner API 17.0%, Test Script Logic 19.1%. Most common fix: Remove Test 31.1% | Low | Yes | **84** | **A** |
| ↳ | Luo, Hariri, Eloussi, Marinov, "An empirical analysis of flaky tests" | FSE '14 | 2014 | A* | 578 | 201 commits / 51 projects; top 3 causes: Async Wait, Concurrency, Test Order Dependency. Percentage for each category: **Not verified** | — | — | — | — |
| ↳ | Playwright docs, Visual comparisons | Official docs | 2026 | N/A | N/A | "Browser rendering can vary based on the host OS, version, settings, hardware…" even headless; baselines are named by browser + platform | — | — | — | — |
| ↳ | Google Testing Blog, "Just Say No to More End-to-End Tests" (M. Wacker) | Engineering blog | 2015 | N/A | N/A | The 70/20/10 ratio was seen only through the page's comment section: **partially verified** | — | — | — | — |
| **4c. CI on every PR, trunk-based, build+test < ~10 minutes** | DORA capability "Continuous integration" (dora.dev) | Industry research | 2016–2024 | N/A | N/A | DORA: merge into trunk at least daily, tests give feedback within a few minutes, builds take at most ~10 minutes (DORA 2018), fixing a broken build is priority number 1. 2024 four keys benchmark: **Not verified** | Low | Yes | **87** | **A** |
| ↳ | Hilton et al., "Usage, costs, and benefits of continuous integration in open-source projects" | ASE '16 | 2016 | A* | 441 | 34 544 projects, 1 529 291 builds, survey of 442 devs: there is evidence that CI helps release more frequently | — | — | — | — |
| ↳ | Zhao et al., "The impact of continuous integration on other software development practices" | ASE '17 | 2017 | A* | 205 | Results more "nuanced" than earlier claims — not every benefit is clear-cut | — | — | — | — |
| 4d. Mutation testing (StrykerJS) for `galaxy-engine` | Just et al., "Are mutants a valid substitute for real faults in software testing?" | FSE '14 | 2014 | A* | 748 | 357 real faults / 5 apps / 321 000 LOC: mutant detection correlates statistically significantly with real fault detection, independent of coverage | Medium–High | Yes | **76** | **B** |
| ↳ | Petrović, Ivanković, Fraser, Just, "Does Mutation Testing Improve Testing Practices?" | ICSE '21 | 2021 | A* | 80 | 14 730 562 mutants; exposure ↔ number of test hunks: Spearman rs = 0.9; 1 043/1 502 (70%) of high-priority bugs coupled with mutants | — | — | — | — |
| ↳ | Petrović & Ivanković, "State of Mutation Testing at Google" | ICSE-SEIP '18 | 2018 | A* (ICSE) | 131 | Used by 6 000 engineers in code review; mutates only changed lines to reduce cost | — | — | — | — |
| 4e. Golden/snapshot tests of the engine output (fixed seed + fixtures) | Vitest snapshot | Official docs | — | N/A | N/A | A paper measuring effectiveness is **Not verified** | Very low | Yes | **72** | **B** |
| 4f. Testing Trophy (integration-heavy) | No peer-reviewed source found | — | — | — | — | **Not verified** | — | — | **60** | **C** |
| 4g. WebGL pixel screenshot diff in CI | Playwright docs; Romano et al. | — | — | — | — | Rendering depends on OS/GPU → a source of Environment-type flakiness (18.7%) | Medium | Yes | **52** | **C** |

Breakdown: 4a 19/15/13/11/15/7/4 · 4b 17/16/14/11/14/8/4 · 4c 17/16/15/11/15/9/4 · 4d 19/18/11/10/11/5/2 · 4e 9/8/14/11/15/10/5.

### P5 — Serverless operations $0

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **5a. Node.js runtime (Fluid compute) for every Route Handler; do not use the Edge runtime** | Vercel docs: Edge Runtime (updated 2026-12-14), Fluid compute (2026-11-19) | Official docs | 2026 | N/A | N/A | "Vercel recommends migrating to Node.js for improved performance and reliability"; from Next.js 16.3 `runtime = 'edge'` is deprecated; Edge code size on Hobby 1 MB; Fluid: bytecode caching (Node 20+, production only), pre-warming, in-function concurrency, enabled by default for new projects since 2025-04-23. No p50/p95 cold start figures in the docs | Very low | Yes | **85** | **A** |
| ↳ | Wang et al., "Peeking Behind the Curtains of Serverless Platforms" | USENIX ATC '18 | 2018 | A | Not verified | >50 000 function instances on AWS Lambda/Azure/GCF. Specific cold start figures: **Not verified** | — | — | — | — |
| ↳ | Shahrad et al., "Serverless in the Wild" | USENIX ATC '20 | 2020 | A | 1074 | Only the metadata was verified; figures: **Not verified** | — | — | — | — |
| **5b. Protect the GitHub token + prevent abuse per OWASP API Top 10 2023** (token only in server env, validate username, rate limit/IP with `@upstash/ratelimit`, limit fan-out) | OWASP API Security Top 10 2023 (API4 Unrestricted Resource Consumption, API7 SSRF, API8 Security Misconfiguration, API10 Unsafe Consumption of APIs) | OWASP | 2023 | N/A | N/A | No measurements. Verified hard constraints: GitHub REST PAT 5 000 req/hour, unauthenticated 60/hour, secondary limit 100 concurrent, 900 points/minute REST, 2 000 points/minute GraphQL; Upstash Redis free 500K commands/month, 250 MB, 1 database | Low | Yes | **82** | **A** |
| 5c. Structured logs + 3 minimal SLIs/SLOs (availability, latency p50/p95/p99, remaining GitHub quota) | Google SRE Book ch.4 "Service Level Objectives" (Jones, Wilkes, Murphy, Smith) | Book (O'Reilly) | 2016 | N/A | Not verified | Guidance: use percentiles instead of the mean; the fewer SLOs the better. Constraints: Vercel Hobby runtime logs are kept for only 1 hour, Drains are not available on Hobby | Low | Yes | **78** | **B** |
| 5d. OpenTelemetry tracing (`instrumentation.ts` + `@vercel/otel`) | Next.js docs "OpenTelemetry" (2026-12-04) | Official docs | 2026 | N/A | N/A | Next.js instruments the root span, route handlers and `fetch` automatically. Needs a backend to receive traces — Hobby has no Drains | Medium | Yes | **70** | **B** |
| 5e. OpenSSF Scorecard action + CONTRIBUTING + good-first-issue | Zahan et al., "OpenSSF Scorecard: On the Path Toward Ecosystem-Wide Automated Security Metrics" | IEEE Security & Privacy | 2023 | N/A (magazine) | 46 | 18 checks, each scored 0–10. Detailed npm/PyPI figures: **Not verified** from the full text | Low | Yes | **72** | **B** |
| ↳ | Tan, Zhou, Sun, "A first look at good first issues on GitHub" | ESEC/FSE '20 | 2020 | A* | 74 | 9 368 GFIs / 816 projects: GFIs usually take more days to resolve than ordinary issues; nearly half of GFIs are **not** resolved by newcomers | — | — | — | — |
| 5f. Health check `/api/health` | Vercel/Next.js | — | — | N/A | N/A | No measurements | Very low | Yes | **71** | **B** |

Breakdown: 5a 15/13/15/12/15/10/5 · 5b 15/12/15/13/15/8/4 · 5c 14/10/15/9/15/10/5 · 5d 13/9/14/7/14/8/5 · 5e 15/12/13/6/14/8/4.

### P6 — Postgres / queue / background job

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **6a. Redis-only (Upstash): payload cache + sorted set for `/api/explore`** | Upstash pricing; Ghemawat et al. §8.4 ("postponing the decision") | Official docs / HotOS '23 | 2026 / 2023 | N/A / A | N/A / 27 | Free: 250 MB, 500K commands/month, 10 GB bandwidth, 1 database | Very low | Yes | **80** | **A** |
| 6b. Time Machine derived from GitHub history (created_at, pushed_at, contributions per year), no stored snapshots | GitHub API | Official docs | — | N/A | N/A | **Not verified** in this session (the GraphQL `contributionsCollection(from,to)` docs were not fetched) | Low | Yes | **73** | **B** |
| 6c. GitHub Actions `schedule` as cron | GitHub docs "Events that trigger workflows" | Official docs | 2026 | N/A | N/A | Shortest interval 5 minutes; may be delayed/dropped under high load; on a public repo it is disabled automatically after 60 days of inactivity | Low | Yes | **72** | **B** |
| 6d. Vercel Cron Jobs (Hobby) | Vercel docs (2026-11-05) | Official docs | 2026 | N/A | N/A | Hobby: at most once/day, accuracy within 1 hour; Cron Jobs are "legacy" and will move to Schedules | Very low | Yes (legacy) | **70** | **B** |
| 6e. Postgres (Neon free) right from the MVP | Neon pricing | Official docs | 2026 | N/A | N/A | Free: 1 GB/project, 100 CU-hours/project/month, suspends after 5 minutes idle, wakes in a "few hundred ms" | Medium | Yes | **62** | **C** |
| 6f. Queue/background worker (QStash, Vercel Workflows/Queues) | Vercel docs | Official docs | 2026 | N/A | N/A | Function duration on Hobby 300 s; `waitUntil` for work after the response; Workflow Events on Hobby 50 000/month | Medium–High | Yes | **55** | **C** |

Breakdown: 6a 12/11/14/13/15/10/5 · 6b 10/9/12/13/15/9/5 · 6c 11/9/14/10/14/9/5 · 6d 11/9/13/9/14/10/4 · 6e 12/10/14/8/9/6/3 · 6f 11/9/13/7/7/5/3.

---

## 3. Verification log

| Paper / Source | How it was verified | Result |
|---|---|---|
| Ghemawat et al., HotOS '23 | Semantic Scholar API (DOI) + read the authors' PDF `pages.cs.wisc.edu/~rgrandl/papers/ms.pdf` (pages 1–6) | Title, authors, venue, DOI 10.1145/3593856.3595909, Table 2 and the 15×/9× figures match. Code: `github.com/ServiceWeaver` (stated in the paper). ACM DL returned 403 |
| Blinowski et al., IEEE Access 2022 | S2 API + abstract from the OpenAlex API | Metadata + the 4 findings in the abstract match. Full text not read; the mostwiedzy page blocks bots |
| Potvin & Levenberg, CACM 2016 | S2 API + OpenAlex | Metadata matches. Full text not read |
| Jaspan et al., ICSE-SEIP 2018 | S2 API + OpenAlex (abstract) | **Title mismatch**: S2/OpenAlex record "…: A Case Study at Google", not "a survey of software engineers at Google" as in the brief. S2 records the year 2017, OpenAlex/venue say 2018. research.google 404, IEEE Xplore returned an empty page |
| Brito et al., Monorepos MLR | arXiv page 1810.09477 + S2 | Metadata matches; venue VEM 2018 per arXiv |
| Parnas 1972 | S2 API | Metadata matches; full text not re-read |
| Cockburn 2005 | Page `alistair.cockburn.us/hexagonal-architecture` | Title, author, HaT TR 2005.02 match |
| Mo et al., TSE | S2 API + OpenAlex abstract | Metadata + abstract findings match. Year: DOI 2019, S2 records 2021 (issue) |
| Le et al., ICSA 2018 | S2 API + OpenAlex abstract | Match |
| MacCormack & Sturtevant, JSS 2016 | S2 API (metadata) | Abstract and figures **Not verified** |
| Gao, Bird, Barr, ICSE 2017 | S2 API + search results pointing to IEEE Xplore and the UCL PDF | Metadata matches; 15%, 59/58 out of 400 bugs taken from the search summary, the PDF was not opened |
| Ray et al., FSE 2014 | S2 API | Metadata matches |
| Berger et al., TOPLAS 2019 | S2 API + OpenAlex abstract | Match (11 → 4 languages) |
| Claessen & Hughes, ICFP 2000 | S2 API | Metadata matches |
| Goldstein et al., ICSE 2024 | S2 API + search summary (UPenn page, researchr) | Metadata matches; "30 interviews" via the summary, PDF not read |
| Romano et al., ICSE 2021 | S2 API + arXiv abs + ar5iv full text | Match. Note: the text says Async Wait 105, the table adds up to 106 (45.1%) |
| Luo et al., FSE 2014 | S2 API + OpenAlex abstract | 201 commits / 51 projects match. Percentage per category **Not verified** (PDF timeout) |
| Just et al., FSE 2014 | S2 API + OpenAlex abstract | Match |
| Petrović et al., ICSE 2021 | S2 API + ar5iv 2103.07189 | Match |
| Petrović & Ivanković, ICSE-SEIP 2018 | S2 API + OpenAlex abstract | Match. S2 records the year 2017 |
| Hilton et al., ASE 2016; Zhao et al., ASE 2017 | S2 API + OpenAlex abstract | Match |
| Memon et al., ICSE-SEIP 2017 | S2 API | Metadata only |
| Wang et al., USENIX ATC 2018 | usenix.org page | Title, authors, pages 133–146 match. S2 title match failed → citations **Not verified**. No DOI (USENIX) |
| Shahrad et al., USENIX ATC 2020 | S2 title match | Metadata only; S2 attaches the arXiv DOI 10.48550/arXiv.2003.03423 |
| Zahan et al., IEEE S&P 2023 | S2 API + arXiv abs 2208.03412 | Metadata matches; S2 records the year 2022 (arXiv). Detailed figures not read |
| Tan, Zhou, Sun, FSE 2020 | S2 API + OpenAlex abstract | Match |
| CORE rank | `portal.core.edu.au/conf-ranks` (CORE2023) | ICSE A*, FSE A*, ASE A*, HotOS A, ICFP A, ISSTA A, USENIX ATC A, ICSA A |
| Vercel docs (Edge runtime, Fluid compute, Cron usage, Hobby plan, Remote Caching) | Fetched directly, with `lastUpdated` 2026-11/12 | Match as cited |
| Next.js OpenTelemetry guide | Fetched directly (2026-12-04) | Match |
| Turborepo caching + boundaries | Fetched `turborepo.dev` | Match; boundaries "experimental" |
| GitHub REST rate limits; Actions `schedule` | Fetched docs.github.com | Match |
| Upstash Redis pricing; `@upstash/ratelimit` overview | Fetched upstash.com | Free tier matches; the rate limit algorithm and the number of commands per check are not on the overview page |
| Neon pricing | Fetched neon.com/pricing | Match |
| OWASP API Top 10 2023 | Fetched api-security.owasp.org | List matches |
| OpenSSF Scorecard README | Fetched github.com/ossf/scorecard | List of checks + risks matches |
| Playwright visual comparisons; fast-check; Zod JSON Schema; dependency-cruiser | Fetched the official docs | Match |
| Segment "Goodbye Microservices" | Fetched twilio.com blog | Match |
| Shopify "Deconstructing the Monolith" | Fetched shopify.engineering | Match |
| Prime Video blog | The original URL 301s to aboutamazon.com | Only a secondary source (InfoQ) → **Not verified from the original source** |
| Google Testing Blog (2015, 2016) | Fetched — the body was not returned | 70/20/10 seen only through comments; the 2016 flaky figures are **Not verified** |
| DORA | Fetched `dora.dev/capabilities/continuous-integration` | Match. The 2024 report and the book Accelerate: not read |
| Google SRE Book ch.4 | Fetched sre.google | Match |

Could not be looked up: Google Scholar citations; official benchmarks/code for most papers (stated explicitly in the References section).

---

## 4. Recommended methods + repo mapping (S/A only)

Ordered by benefit/effort ratio for the 30-day MVP.

### R1 — Modular monolith, one deployable (1a, 90, S)

- **Problem:** the "no microservices" decision.
- **Evidence:** HotOS '23 (28 vs 78 cores, 2.66 vs 5.47 ms; co-located: 9 cores, 0.38 ms); Blinowski 2022 (the monolith is faster on 1 machine); Segment, Shopify. Ghemawat §8.4: write a single binary first, postpone the decision to split.
- **Applied at:** `apps/web/app/api/**/route.ts` is the only backend. Do not create `apps/api`, `apps/worker`.
- **Steps:** (1) all business logic lives in packages and is called by Route Handlers as function calls; (2) no internal HTTP calls between routes; (3) write a short ADR in `docs/` stating the conditions for splitting (see R9).
- **Expected benefit:** no internal network hops, one CI/CD pipeline. Figures for GitGalaxy: **Estimated impact** — there is no dedicated benchmark.
- **Risk/trade-off:** poor fault isolation (Segment); one heavy route can eat up all 4 CPU-hrs of Active CPU/month on Hobby. Migration risk: none. Operational/cost: $0.
- **Measure:** p50/p95/p99 latency per route, Active CPU-hrs/month on the Vercel dashboard.

### R2 — CI on every PR, trunk-based, under ~10 minutes (4c, 87, A)

- **Evidence:** DORA (build ≤ ~10 minutes, merge daily, fix broken builds first); Hilton ASE '16; Zhao ASE '17 (the benefits are nuanced, not absolute).
- **Applied at:** `.github/workflows/ci.yml`.
- **Steps:** one job: `pnpm install --frozen-lockfile` → typecheck → lint → `vitest run` → build; a separate Playwright smoke job that runs only when `apps/web` changes. Branch protection requires green CI.
- **Expected benefit:** regressions are detected before merge. **Estimated impact**: CI of 2–4 minutes at MVP scale.
- **Risk:** GitHub Actions is free for public repos; flaky E2E erodes trust → see R4.
- **Measure:** CI duration p50/p95, rate of red runs on `main`, time to fix a broken build.

### R3 — TypeScript strict + schema-first validation at the trust boundary (3a, 85, A)

- **Evidence:** Gao ICSE '17 (~15% of public bugs catchable by static types, conservative); Berger TOPLAS '19 is a reminder not to overstate; static types cannot check runtime data from GitHub/Redis → validation is needed (OWASP API10:2023).
- **Applied at:** `packages/galaxy-schema/` is the single source of truth (Zod schemas + `z.infer` for `Galaxy`, `Planet`, `Moon`, `Connection`). Validate in exactly 3 places: (a) `packages/github-sdk/repositories.ts`, `contributions.ts` — after receiving the GitHub response, before normalizing; (b) where the cache is read; (c) the input of `apps/web/app/api/**` (username, query params). Do **not** validate inside `galaxy-engine` (data is trusted past the boundary).
- **Steps:** `strict: true` + `noUncheckedIndexedAccess` in the root tsconfig; the GitHub schema declares only the fields actually used; export JSON Schema with `z.toJSONSchema()` when the CLI/Action needs it (postponed until then).
- **Expected benefit:** data shape errors surface at the boundary instead of turning into NaN in a shader. Bug reduction rate for this repo: **Estimated impact**.
- **Risk:** Zod ends up in the client bundle if schemas are imported on the client → import only types (`import type`) on the client side. Valibot is lighter but not verified.
- **Measure:** number of validation errors/day (logs), number of "undefined/NaN" bugs that slip into production (defect escape).

### R4 — Test pyramid skewed toward the pure core; E2E smoke only; no WebGL pixel-diff (4b, 84, A)

- **Evidence:** Romano ICSE '21 (45.1% of flaky UI tests due to Async Wait, web 52.0%; 18.7% due to Environment; 31.1% of cases "fixed" by deleting the test); Playwright docs (rendering differs by OS/hardware/headless).
- **Applied at:** tests live next to the code: `packages/*/src/**/*.test.ts`. `apps/web/e2e/` has at most 2–3 smoke tests. Drop the `tests/` directory at the root.
- **Steps:** (1) the engine returns a pure scene description (JSON) → assert on data, not on pixels; (2) E2E: open `/u/<fixture>`, wait for an explicit DOM signal (for example `data-ready` on the canvas wrapper), assert that there are no console errors; (3) mock GitHub with fixtures, no real network calls in CI; (4) use Playwright's web-first assertions, no `waitForTimeout`.
- **Expected benefit:** avoids the largest group of flakiness causes. **Estimated impact** on the flaky rate.
- **Risk:** purely visual bugs (a shader with the wrong color) are not caught automatically → accepted for the MVP, check by hand before release.
- **Measure:** flaky rate = number of tests passing after retry / total runs; E2E job time.

### R5 — Property-based testing for the generator (4a, 84, A)

- **Evidence:** QuickCheck ICFP '00; Goldstein ICSE '24 (most valuable for complex code; the hardest part is writing properties/generators).
- **Applied at:** `packages/galaxy-engine/generators/*.test.ts`, `algorithms/*.test.ts`.
- **Steps:** only 4–5 high-leverage properties: (1) determinism — same input + seed ⇒ output `toEqual`; (2) every coordinate/radius is finite and within bounds; (3) number of planets = number of input repos, no duplicate ids; (4) permutation invariance — reordering the input repos does not change the layout (if the design requires it); (5) schema round-trip `parse(serialize(x))` equals `x`. Add 2–3 golden fixtures (4e) to lock the output across versions, because share links depend on it.
- **Prerequisite:** the engine does not use `Math.random()`/`Date.now()`; it receives a seeded PRNG and `now` as parameters.
- **Expected benefit:** catches edge cases (0 repos, 1 repo, 5 000 repos, stars = 0, unicode names). **Estimated impact**.
- **Risk:** writing data generators takes effort (Goldstein). Limit `numRuns` so CI does not slow down.
- **Measure:** number of counterexamples found; engine test time; (after the MVP) mutation score.

### R6 — Node.js runtime for every Route Handler (5a, 85, A)

- **Evidence:** Vercel docs 2026-12: recommend moving to Node.js; `runtime = 'edge'` deprecated since Next.js 16.3; Edge code size on Hobby 1 MB; Fluid compute reduces cold starts (bytecode cache, pre-warming, concurrency).
- **Applied at:** `apps/web/app/api/**/route.ts` — do **not** export `runtime`. Do not write Edge-dependent code.
- **Steps:** leave the default; keep functions small (Octokit + Zod + Upstash client, no importing Three on the server); set `Cache-Control` so the CDN answers instead of the function whenever possible (details belong to the caching agent).
- **Expected benefit:** avoids a forced migration later; Octokit runs with no API restrictions. Specific cold start: **Estimated impact** — the docs publish no figures.
- **Risk:** no longer running "close to the user" — accepted because the data is at GitHub + Upstash in one region.
- **Measure:** cold-start p50/p95/p99 = duration of the first request after idle, taken from logs with a `cold` flag (a module-scope variable).

### R7 — Functional core / imperative shell for `@gitgalaxy/engine` (2a, 83, A)

- **Evidence:** Parnas 1972; Mo TSE (Unstable Interface and Crossing cause the most bugs, 19 projects); Le ICSA '18 (smell ⇒ issues + maintenance effort).
- **Dependency rule:** `galaxy-schema` ← `galaxy-engine` (core) ← adapter. `galaxy-engine` has `dependencies` = `galaxy-schema` only. Forbidden: `react`, `three`, `@react-three/*`, `octokit`, `@upstash/*`, `fetch`, `process.env`, `Date.now`, `Math.random`.
- **Violations in the planned layout:** `packages/galaxy-engine/{shaders,renderers}` need Three.js/WebGL → that pulls Three into the core, and the CLI and GitHub Action would have to install Three. `physics/` is only valid if it is pure math.
- **Applied at:** `packages/galaxy-engine/{generators,algorithms}` (+ `physics` if pure) export `generateGalaxy(input, seed) → SceneDescription`. Move `shaders/` and `renderers/` into `apps/web/` (for example `apps/web/src/scene/`); split them into a separate renderer package once there is a second consumer (embed).
- **Enforcement without a new tool:** pnpm does not hoist undeclared dependencies → the engine doing `import 'three'` fails immediately because `three` is not in its `package.json`. Add one test: read the engine's `package.json` and assert the `dependencies` list. dependency-cruiser (2b, B) is added only when there is an actual violation.
- **`github-sdk/cache.ts`:** caching is a concern of the shell. `github-sdk` takes a parameter `cache?: { get, set }`; the Upstash implementation lives in `apps/web`. The CLI/Action passes a different cache or none.
- **Expected benefit:** the engine runs in Node, a Web Worker, the CLI, the Action without modification; engine tests need no DOM/WebGL. **Estimated impact**.
- **Risk:** `SceneDescription` is precisely the "interface" most likely to become unstable (Mo et al.) → keep it small, version it (R8), do not publish to npm until it is stable.
- **Measure:** number of runtime dependencies of the engine (target: 1); engine test time; number of breaking changes to `SceneDescription` per month.

### R8 — `schemaVersion` in the cache key, validate on read (3b, 81, A)

- **Evidence:** HotOS '23 C2: 2/3 of the catastrophic failures in the cited study were due to cross-version interaction; a cached payload written by an old deploy and read by a new deploy is exactly that case.
- **Applied at:** `packages/galaxy-schema/` exports the constant `SCHEMA_VERSION`; the cache adapter in `apps/web` uses the key `gg:v{SCHEMA_VERSION}:galaxy:{login}`.
- **Steps:** bump the version when the schema changes incompatibly; read the cache → `safeParse` → on failure treat it as a miss and overwrite; every key has a TTL so old versions expire on their own, no migration script needed.
- **Expected benefit:** a deploy never crashes because of an old payload. **Estimated impact**.
- **Risk:** bumping the version cools the entire cache → costs GitHub quota (5 000 req/hour) right after a deploy; a rate limit (R9) is needed so the token is not exhausted.
- **Measure:** `safeParse` failure rate on cache reads; cache hit rate before/after a deploy.

### R9 — Token protection + abuse prevention (5b, 82, A)

- **Evidence:** OWASP API Top 10 2023 (API4, API7, API8, API10); GitHub hard limits 5 000 req/hour/PAT, 100 concurrent, 2 000 points/minute GraphQL; Upstash free 500K commands/month.
- **Applied at:** `apps/web/app/api/**/route.ts`, `packages/github-sdk/client.ts`.
- **Steps:**
  1. The token lives only in server env (`GITHUB_TOKEN`), with no `NEXT_PUBLIC_` prefix; a fine-grained PAT with read access to public data only; `github-sdk/client.ts` takes the token as a parameter and does not read env itself.
  2. Validate the username with a schema before every call (API7/API10): alphanumeric characters and hyphens only, maximum length per GitHub's rules — the exact rules are **Not verified** in this session and need to be checked against the GitHub docs.
  3. Rate limit by IP with `@upstash/ratelimit` only on the cache-miss path (the cache-hit path costs no rate limit commands).
  4. Limit fan-out: a ceiling on the number of repos/pages per user; do not accept arbitrary URLs from the client.
  5. Read GitHub's rate limit headers; when the quota is running low, return old cached data instead of making further calls.
  6. Do not log the token/Authorization header; enable GitHub's secret scanning + Dependabot.
- **Expected benefit:** one person spamming random usernames does not burn through the shared quota. **Estimated impact**.
- **Risk/cost:** every rate limit check costs Redis commands (the number of commands per check is **Not verified**) → the 500K/month budget is a real constraint; it needs to be measured.
- **Measure:** remaining GitHub quota (hourly min), number of 429s returned, Redis commands/day versus 500K/month, error rate.

### R10 — Monorepo pnpm workspace (1b, 81, A) and Redis-only (6a, 80, A)

- **Monorepo:** Jaspan ICSE-SEIP '18 + Potvin CACM '16 support visibility and centralized dependency management; the drawbacks of a monorepo (access control, separate toolchains) do not apply to a solo dev. Apply: `pnpm-workspace.yaml`, `workspace:*`. Measure: `pnpm install` time, number of PRs touching multiple packages.
- **Redis-only:** `/api/explore` = one sorted set (score = time of viewing or stars) + the cached payload; Time Machine tries option 6b first (derived from GitHub history, no stored snapshots). Measure: Redis storage versus 250 MB, commands/month versus 500K.
- **Trigger conditions for Postgres (6e):** at least one of the following is needed: (a) multi-dimensional queries on the gallery (language filter + sorting + pagination + search); (b) user accounts/user-generated data that must be durable; (c) data exceeding ~250 MB; (d) historical snapshots that GitHub cannot reproduce and that cannot be recovered once lost. At that point Neon free (1 GB/project, suspends after 5 minutes, wakes in a few hundred ms) is enough.
- **Trigger conditions for a queue/background job (6f):** a single user fetch exceeds the 300 s duration limit, or bulk precomputation is needed. Before that: `waitUntil` for work after the response; periodic refresh with GitHub Actions `schedule` (≥5 minutes, may be late, disabled automatically after 60 days of repo inactivity) or Vercel Cron on Hobby (once/day, off by up to 1 hour, currently legacy).

### Parts over-engineered relative to the MVP (proposed to cut/postpone)

Direct evidence for these items is thinner than for the items above; they are mostly inferred from Parnas (a module should hide a decision that is likely to change), Mo et al. (unstable interfaces are the largest source of bugs) and the free tier constraints. Treat as **Estimated impact**.

| Planned component | Proposal | Reason |
|---|---|---|
| `packages/ui/` | Cut; put components in `apps/web` | Only 1 consumer. Split when there is a second app (embed) |
| `packages/galaxy-engine/{shaders,renderers}` | Move into `apps/web` | Violates the dependency rule of R7 |
| `packages/github-sdk/cache.ts` | Becomes an injected parameter; implementation in `apps/web` | Avoids tying the SDK to Upstash |
| `docker-compose.yml` | Cut | Upstash uses HTTP, there is no local service that needs to run; local dev uses an in-memory `Map` as the cache adapter |
| PostgreSQL | Postpone, per the conditions in R10 | 6e scores C for the MVP |
| `tests/` at the root | Cut; tests next to the code, E2E in `apps/web/e2e` | R4 |
| Turborepo | Postpone (1c, B) | 3 packages + 1 app: `pnpm -r` and `pnpm --filter` are enough; the Turborepo docs themselves say the cache can be slower for fast tasks. Add it when CI > ~5 minutes (the threshold is **Estimated**) |
| `turbo boundaries` | Do not use | Experimental |
| Edge runtime | Do not use | Deprecated in Next.js 16.3 |
| OpenTelemetry tracing | Postpone (5d, B) | Hobby has no Drains, logs are kept for 1 hour → traces have no verified free destination |
| Mutation testing | Postpone until after the MVP (4d, B) | Strong evidence but high running cost; when done, run it only on `galaxy-engine`, on a schedule |
| OpenSSF Scorecard, good-first-issue | After going public (5e, B) | Tan FSE '20: nearly half of GFIs are not resolved by newcomers → GFIs need a clear description, a small scope, and someone to support them |
| CLI, GitHub Action, embed | After the MVP | R7 keeps this cheap later on |

Proposed MVP layout: `apps/web/`, `packages/galaxy-schema/`, `packages/galaxy-engine/`, `packages/github-sdk/`, `docs/`, `examples/` (optional).

B-tier work that should still be done at a minimal level because it is nearly free: one JSON log line per request (`route`, `status`, `durationMs`, `cacheHit`, `cold`, `ghRemaining`) and `/api/health` returning the version + Redis status.

---

## 5. Measurement plan

| Metric | How to measure | Baseline | Target (**Estimated**, no data yet) |
|---|---|---|---|
| CI duration p50/p95 | GitHub Actions run duration | Measure in week 1 | p95 < 10 minutes (DORA threshold) |
| Build cache hit rate | Only when Turborepo is enabled: ratio of cached tasks / total; "Time Saved" on the Vercel Remote Cache dashboard | N/A for the MVP | Decide whether to keep/drop Turborepo based on measurements |
| Defect escape | Issues labeled `bug` found after deploy / total bugs | 0 | Track the trend, no threshold set |
| Flaky rate | Playwright: tests passing after retry / total runs | 0 | < 1% of runs |
| Mutation score (after the MVP) | StrykerJS on `galaxy-engine` | First measurement | Track the trend |
| Property test | Number of counterexamples, run time | — | Engine tests < 30 s |
| Cold start p50/p95/p99 | Log `durationMs` with `cold=true` | Measure in the first week of production | Record, no SLO set yet |
| Latency p50/p95/p99 per route | JSON logs; split cache hit / miss | Measure in the first week | Proposed SLO: p95 cache-hit < 300 ms, p95 cache-miss < 5 s |
| Availability / error rate | 5xx / total requests | — | Proposed SLO 99% monthly (not set higher than the free tier allows) |
| GitHub quota | `x-ratelimit-remaining` hourly min | — | Never reaches 0 |
| Redis usage | Upstash dashboard: commands/month, MB | — | < 500K commands, < 250 MB |
| Vercel usage | Active CPU-hrs, invocations | — | < 4 CPU-hrs, < 1M invocations |
| Engine purity | `dependencies` of `galaxy-engine` | — | `galaxy-schema` only |
| Cache schema mismatch | `safeParse` failure rate on cache reads | — | ~0 outside version bumps |

Limitation: Hobby runtime logs are kept for only 1 hour → long-term percentiles have to be accumulated by hand (for example counters in Redis) and that costs commands; consider sampling.

A/B benchmarks for decisions still open:
- Turborepo: CI without Turborepo vs with Turborepo + Remote Cache, 20 consecutive PRs, compare p50/p95.
- Rate limit: number of Redis commands per cache-miss request with and without `@upstash/ratelimit`.
- Time Machine: 6b (derived from GitHub) vs snapshots stored in Redis — number of GitHub requests and MB of storage per user.

---

## 6. References

Citations = Semantic Scholar, 2026-12-22. "Official GitHub" and "Benchmark" are filled in only when seen in a source that was read.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Towards Modern Development of Cloud Applications | S. Ghemawat, R. Grandl, S. Petrovic, M. Whittaker, P. Patel, I. Posva, A. Vahdat | 2023 | HotOS '23 | A | 27 | 10.1145/3593856.3595909 | https://doi.org/10.1145/3593856.3595909 | github.com/ServiceWeaver | App with 11 microservices (ref [41] in the paper), Locust, 10 000 QPS | Logical monolith + distributed runtime + atomic deploy |
| 2 | Monolithic vs. Microservice Architecture: A Performance and Scalability Evaluation | G. Blinowski, A. Ojdowska, A. Przybyłek | 2022 | IEEE Access | N/A | 257 | 10.1109/ACCESS.2022.3152803 | https://doi.org/10.1109/ACCESS.2022.3152803 | Not verified | Reference web app, 4 versions (Java/.NET), local + Azure | The monolith is faster on 1 machine; vertical scaling is cheaper |
| 3 | Why Google stores billions of lines of code in a single repository | R. Potvin, J. Levenberg | 2016 | CACM | N/A | 199 | 10.1145/2854146 | https://doi.org/10.1145/2854146 | N/A | N/A | Describes the monorepo at Google |
| 4 | Advantages and Disadvantages of a Monolithic Repository: A Case Study at Google | C. Jaspan, M. Jorde, A. Knight, C. Sadowski, E. K. Smith, C. Winter, E. Murphy-Hill | 2018 | ICSE-SEIP '18 | A* (ICSE) | 33 | 10.1145/3183519.3183550 | https://doi.org/10.1145/3183519.3183550 | N/A | Survey + developer tool logs | Monorepo vs multi-repo trade-offs |
| 5 | Monorepos: A Multivocal Literature Review | G. Brito, R. Terra, M. T. Valente | 2018 | VEM workshop / arXiv | Not verified | 9 | 10.48550/arXiv.1810.09477 | https://arxiv.org/abs/1810.09477 | N/A | N/A | Synthesis of monorepo benefits/challenges |
| 6 | On the criteria to be used in decomposing systems into modules | D. L. Parnas | 1972 | CACM | N/A | 5221 | 10.1145/361598.361623 | https://doi.org/10.1145/361598.361623 | N/A | N/A | Information hiding |
| 7 | Hexagonal (Ports & Adapters) Architecture | A. Cockburn | 2005 | HaT Technical Report 2005.02 | N/A | Not verified | N/A | https://alistair.cockburn.us/hexagonal-architecture | N/A | N/A | Ports & adapters |
| 8 | Architecture Anti-Patterns: Automatically Detectable Violations of Design Principles | R. Mo, Y. Cai, R. Kazman, L. Xiao, Q. Feng | 2019 | IEEE TSE | N/A | 77 | 10.1109/TSE.2019.2910856 | https://doi.org/10.1109/TSE.2019.2910856 | Not verified | 19 large projects | Architecture anti-patterns ⇒ bug/change-proneness |
| 9 | An Empirical Study of Architectural Decay in Open-Source Software | D. M. Le, D. Link, A. Shahbazian, N. Medvidović | 2018 | ICSA '18 | A | 98 | 10.1109/ICSA.2018.00027 | https://doi.org/10.1109/ICSA.2018.00027 | Not verified | 421 versions / 8 systems | Smell ⇒ issues + maintenance effort |
| 10 | Technical debt and system architecture: The impact of coupling on defect-related activity | A. MacCormack, D. J. Sturtevant | 2016 | Journal of Systems and Software | N/A | 50 | 10.1016/j.jss.2016.06.007 | https://doi.org/10.1016/j.jss.2016.06.007 | N/A | Not verified | Not verified (metadata only) |
| 11 | To Type or Not to Type: Quantifying Detectable Bugs in JavaScript | Z. Gao, C. Bird, E. T. Barr | 2017 | ICSE '17 | A* | 101 | 10.1109/ICSE.2017.75 | https://doi.org/10.1109/ICSE.2017.75 | Not verified | 400 public bugs | ~15% of bugs catchable by Flow/TypeScript |
| 12 | A large scale study of programming languages and code quality in GitHub | B. Ray, D. Posnett, V. Filkov, P. Devanbu | 2014 | FSE '14 | A* | 535 | 10.1145/2635868.2635922 | https://doi.org/10.1145/2635868.2635922 | Not verified | 729 GitHub projects (per [13]) | Language–defect association (partly refuted) |
| 13 | On the Impact of Programming Languages on Code Quality: A Reproduction Study | E. D. Berger, C. Hollenbeck, P. Maj, O. Vitek, J. Vitek | 2019 | ACM TOPLAS | N/A | 77 | 10.1145/3340571 | https://doi.org/10.1145/3340571 | Not verified | Data of [12] | 11 → 4 languages, very small effect size |
| 14 | QuickCheck: a lightweight tool for random testing of Haskell programs | K. Claessen, J. Hughes | 2000 | ICFP '00 | A | 1637 | 10.1145/351240.351266 | https://doi.org/10.1145/351240.351266 | N/A | N/A | Property-based testing |
| 15 | Property-Based Testing in Practice | H. Goldstein, J. W. Cutler, D. Dickstein, B. C. Pierce, A. Head | 2024 | ICSE '24 | A* | 66 | 10.1145/3597503.3639581 | https://doi.org/10.1145/3597503.3639581 | N/A | 30 interviews (Jane Street) | PBT in practice: benefits and barriers |
| 16 | An Empirical Analysis of UI-Based Flaky Tests | A. Romano, Z. Song, S. Grandhi, W. Yang, W. Wang | 2021 | ICSE '21 | A* | 66 | 10.1109/ICSE43902.2021.00141 | https://arxiv.org/abs/2103.02669 | Not verified | 235 flaky tests / 62 projects | Causes of and fixes for flaky UI tests |
| 17 | An empirical analysis of flaky tests | Q. Luo, F. Hariri, L. Eloussi, D. Marinov | 2014 | FSE '14 | A* | 578 | 10.1145/2635868.2635920 | https://doi.org/10.1145/2635868.2635920 | N/A | 201 commits / 51 projects | Classification of flakiness causes |
| 18 | Are mutants a valid substitute for real faults in software testing? | R. Just, D. Jalali, L. Inozemtseva, M. D. Ernst, R. Holmes, G. Fraser | 2014 | FSE '14 | A* | 748 | 10.1145/2635868.2635929 | https://doi.org/10.1145/2635868.2635929 | Not verified | 357 real faults / 5 apps | Mutant score correlates with real fault detection |
| 19 | Does Mutation Testing Improve Testing Practices? | G. Petrović, M. Ivanković, G. Fraser, R. Just | 2021 | ICSE '21 | A* | 80 | 10.1109/ICSE43902.2021.00087 | https://arxiv.org/abs/2103.07189 | N/A | 14.7M mutants, 1 502 bugs (Google) | 70% of bugs coupled with mutants |
| 20 | State of Mutation Testing at Google | G. Petrović, M. Ivanković | 2018 | ICSE-SEIP '18 | A* (ICSE) | 131 | 10.1145/3183519.3183521 | https://doi.org/10.1145/3183519.3183521 | N/A | Deployment at Google | Diff-based mutation testing in code review |
| 21 | Usage, costs, and benefits of continuous integration in open-source projects | M. Hilton, T. Tunnell, K. Huang, D. Marinov, D. Dig | 2016 | ASE '16 | A* | 441 | 10.1145/2970276.2970358 | https://doi.org/10.1145/2970276.2970358 | Not verified | 34 544 projects, 1 529 291 builds | CI helps release more frequently |
| 22 | The impact of continuous integration on other software development practices: A large-scale empirical study | Y. Zhao, A. Serebrenik, Y. Zhou, V. Filkov, B. Vasilescu | 2017 | ASE '17 | A* | 205 | 10.1109/ASE.2017.8115619 | https://doi.org/10.1109/ASE.2017.8115619 | Not verified | Hundreds of GitHub projects using Travis CI | The impact of CI is nuanced |
| 23 | Taming Google-Scale Continuous Testing | A. Memon, Z. Gao, B. Nguyen, S. Dhanda, E. Nickell, R. Siemborski, J. Micco | 2017 | ICSE-SEIP '17 | A* (ICSE) | 265 | 10.1109/ICSE-SEIP.2017.16 | https://doi.org/10.1109/ICSE-SEIP.2017.16 | N/A | Not verified | Not verified (metadata only) |
| 24 | Peeking Behind the Curtains of Serverless Platforms | L. Wang, M. Li, Y. Zhang, T. Ristenpart, M. Swift | 2018 | USENIX ATC '18 | A | Not verified | N/A | https://www.usenix.org/conference/atc18/presentation/wang-liang | Not verified | >50 000 function instances (AWS, Azure, GCF) | Measures cold start, scalability, isolation |
| 25 | Serverless in the Wild: Characterizing and Optimizing the Serverless Workload at a Large Cloud Provider | M. Shahrad et al. | 2020 | USENIX ATC '20 | A | 1074 | 10.48550/arXiv.2003.03423 (arXiv) | https://arxiv.org/abs/2003.03423 | Not verified | Not verified | Not verified (metadata only) |
| 26 | OpenSSF Scorecard: On the Path Toward Ecosystem-Wide Automated Security Metrics | N. Zahan, P. Kanakiya, B. Hambleton, S. Shohan, L. Williams | 2023 | IEEE Security & Privacy 21(6) | N/A | 46 | 10.1109/MSEC.2023.3279773 | https://arxiv.org/abs/2208.03412 | github.com/ossf/scorecard (tool) | npm + PyPI | Evaluates Scorecard on 2 ecosystems |
| 27 | A first look at good first issues on GitHub | X. Tan, M. Zhou, Z. Sun | 2020 | ESEC/FSE '20 | A* | 74 | 10.1145/3368089.3409746 | https://doi.org/10.1145/3368089.3409746 | Not verified | 9 368 GFIs / 816 projects | Effectiveness and problems of GFIs |

Non-paper sources (fetched 2026-12-22):
- Segment/Twilio — Goodbye Microservices: https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices
- Shopify — Deconstructing the Monolith: https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity
- Prime Video (secondary source): https://www.infoq.com/news/2023/05/prime-ec2-ecs-saves-costs
- Vercel — Edge Runtime: https://vercel.com/docs/functions/runtimes/edge · Fluid compute: https://vercel.com/docs/fluid-compute · Cron usage: https://vercel.com/docs/cron-jobs/usage-and-pricing · Hobby plan: https://vercel.com/docs/plans/hobby · Remote Caching: https://vercel.com/docs/monorepos/remote-caching
- Next.js — OpenTelemetry: https://nextjs.org/docs/app/guides/open-telemetry
- Turborepo — Caching: https://turborepo.dev/docs/crafting-your-repository/caching · Boundaries: https://turborepo.dev/docs/reference/boundaries
- GitHub — REST rate limits: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api · Workflow triggers: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- Upstash — Redis pricing: https://upstash.com/pricing/redis · Ratelimit: https://upstash.com/docs/redis/sdks/ratelimit-ts/overview
- Neon — Pricing: https://neon.com/pricing
- OWASP API Security Top 10 2023: https://api-security.owasp.org/editions/2023/en/0x11-t10
- OpenSSF Scorecard: https://github.com/ossf/scorecard
- Google SRE Book ch.4: https://sre.google/sre-book/service-level-objectives/
- DORA — Continuous integration: https://dora.dev/capabilities/continuous-integration/
- Google Testing Blog: https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html · https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html
- Playwright — Visual comparisons: https://playwright.dev/docs/test-snapshots
- fast-check: https://fast-check.dev/docs/introduction/why-property-based/
- Zod — JSON Schema: https://zod.dev/json-schema
- dependency-cruiser: https://github.com/sverweij/dependency-cruiser
- CORE portal: https://portal.core.edu.au/conf-ranks/

### Not verified list (summary)

1. The original Prime Video blog (only InfoQ is available).
2. Title of Jaspan et al.: the index sources record "A Case Study at Google", which differs from the title in the brief.
3. Percentage per category in Luo et al.; figures of MacCormack & Sturtevant, Wang et al., Shahrad et al., Memon et al., Zahan et al. (full text).
4. The 70/20/10 ratio and the flaky figures of the Google Testing Blog; the DORA 2024 benchmark; the book Accelerate.
5. Citations of Wang et al., Cockburn, the SRE Book; all of Google Scholar.
6. Docs for Valibot, StrykerJS, GitHub GraphQL `contributionsCollection`, GitHub's username rules, the number of Redis commands per `@upstash/ratelimit` check, Turborepo's summary flag.
7. Every "Estimated impact" figure — there is no benchmark on the repo yet because the repo is still empty.
