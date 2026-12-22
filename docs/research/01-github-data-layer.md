# 01 — GitHub Data Layer (`packages/github-sdk`, `apps/web/app/api/*`)

> Research date: 2026-12-22. Greenfield repo (spec only). Every figure not quoted from a source is explicitly marked **"Estimated impact"**.
> Citation count: Semantic Scholar Graph API (`api.semanticscholar.org`), queried 2026-12-22. CORE rank: `portal.core.edu.au`, CORE2023 set, queried 2026-12-22.
> Any field that could not be verified is marked verbatim **"Not verified"**.

## 1. Problems

| # | Problem | Constraints verified from sources |
|---|---|---|
| P1 | GitHub rate limit when many visitors open a galaxy | REST: 60 req/h unauth (per IP), 5,000 req/h with a PAT; secondary: ≤100 concurrent (shared across REST+GraphQL), ≤900 points/minute REST, ≤2,000 points/minute GraphQL, ≤90s CPU/60s. GraphQL: 5,000 points/h/user; cost = (total number of requests needed for each connection) / 100, rounded, minimum 1; ≤500,000 nodes/call; `first`/`last` within 1–100; 10s timeout, and extra points are deducted on timeout. A 304 from a conditional request does not count against the primary limit **if** the request carries a valid `Authorization`. GitHub recommends making calls **sequentially**, not in parallel. (docs.github.com) |
| P2 | Caching: TTL, SWR, CDN, stampede, negative cache | Vercel CDN caches a Function's response when `s-maxage` is present; supports `stale-while-revalidate`, `stale-if-error`; cacheable statuses are `200, 404, 410, 301, 302, 307, 308`; the request must not carry `Authorization`; response ≤10MB; cached per region, best-effort (may be evicted). Upstash Redis free: 500K commands/month, 250MB (the comparison table says 256MB), request ≤10MB, 1 database. Vercel Hobby: 1.000.000 function invocations, 4 CPU-hrs Active CPU, 1.000.000 CDN requests, 100GB Fast Data Transfer / month; function max 300s. |
| P3 | Resilience when calling external APIs | GitHub: when rate limited you must wait for `retry-after` / `x-ratelimit-reset`; if neither is present, wait ≥1 minute and then use exponential backoff; continuing to call while limited can get the integration banned. |
| P4 | Protecting our own API | Serverless has no in-process state → the counter must live in Redis; every check costs commands out of the 500K/month quota. |
| P5 | Time Machine | **Major change in 2026:** GitHub restricted the stargazer/watcher lists to admins + collaborators (docs say "In July 2026"; GitHub Blog says 22/07). The new endpoint `GET /repos/{owner}/{repo}/stargazers/history` returns star counts by week/day, `per_page` max 30 (weeks), `page` max 100. |

## 2. Candidate methods

Scoring scale: Scientific 20 · Experimental 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C <70. Only S/A are recommended.

Score breakdowns are listed in the order `Sci/Exp/Prod/Perf/Compat/Simpl/Maint`.

### P1 — Fetching user + repos + languages with few round trips

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M1.1 GraphQL, 1 query/page** (`user.repositories(first:100)` with `languages`, `stargazerCount`, `forkCount`, `isArchived`, `createdAt`, `pushedAt`), sequential cursor pagination | Brito, Mombach, Valente — *Migrating to GraphQL: A Practical Assessment*; Brito & Valente — *REST vs GraphQL: A Controlled Experiment*; GitHub GraphQL docs | SANER; ICSA | 2019; 2020 | A; A | 63; 62 | Returned JSON reduced by 94% in number of fields and 99% in number of bytes (median, 7 systems) — abstract arXiv 1906.07535 | The paper does not measure latency. 1 round trip/100 repos — Estimated impact | Low | Yes (official API) | 15/15/15/14/15/8/4 = **86** | **A** |
| M1.2 REST + conditional request (`ETag`/`If-None-Match`, 304 does not count against the limit when authenticated) | GitHub REST best practices; RFC 9111 §4.3 | IETF Standards Track (STD 98) | 2022 | N/A | N/A | No measurements in the source | N/A | Medium (store ETags; N+1 calls for `/languages` per repo) | Yes | 14/8/15/10/11/6/4 = **68** | C |
| M1.3 `@octokit/plugin-throttling` (Bottleneck) | Official octokit README (MIT) | N/A | N/A | N/A | N/A | No measurements | N/A | Low in 1 process; multi-instance needs Bottleneck + Redis (`redis`/`ioredis`) | Yes, but the in-memory state is not shared between serverless instances | 8/5/14/8/12/9/5 = **61** | C |
| M1.4 GitHub App installation token / visitor's OAuth token to multiply the budget | GitHub rate-limit docs (installation: 5.000/h, +50/h per repo >20, ceiling 12,500) | N/A | N/A | N/A | N/A | No measurements | N/A | High (OAuth flow, token storage) | Yes | 10/5/14/12/10/5/3 = **59** | C |

Note: M1.2 does not score high enough to be the main strategy (REST needs 1 `/languages` call per repo → 1,000 repos ≈ 1,000+ calls) but is useful for single endpoints; see Phase 3 in section 4.

### P2 — Caching & stampede

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M2.1 CDN cache: `s-maxage` + `stale-while-revalidate` + `stale-if-error`** (with 404 negative cache) | RFC 5861 (Nottingham); RFC 9111; Vercel CDN Cache docs | RFC Informational; IETF STD 98; vendor docs | 2010; 2022 | N/A | N/A | No benchmark in the source | A HIT is served at the region, without running the function (Vercel docs) | Very low (1 header) | Yes | 17/10/15/15/15/10/5 = **87** | **A** |
| **M2.2 XFetch — probabilistic early expiration** on Redis | Vattani, Chierichetti, Lowenstein — *Optimal Probabilistic Cache Stampede Prevention* | PVLDB 8(8) / VLDB 2015 | 2015 | A* (VLDB) | 4 (Semantic Scholar — looks unusually low; Google Scholar: Not verified) | Real 1-week trace of goodreads.com (n≈140, recompute 10s): with Exp(λ=1) "most stampedes have size 1 … or 2, and no stampede is larger than 8"; uniform (Perl CHI style) averages ~10, at times ≥20. Recompute 1 minute (n≈840): no stampede >10, uniform exceeds 80 and 50 | Early-expiration gap O(log n) × Δ | Low (1 formula, no lock) | The paper states Perl CHI/Drupal use the uniform variant; adoption of the Exp variant: Not verified | 19/17/10/12/14/9/5 = **86** | **A** |
| **M2.3 Lease / lock on cache miss** (`SET NX EX`) | Nishtala et al. — *Scaling Memcache at Facebook* | NSDI '13 | 2013 | CORE2023 lists "National: USA" | 1003 | Peak DB query rate 17K/s → 1.3K/s with leases (token issued once/10s/key), §3.2.1 | Clients that lose the lease wait briefly and retry | Medium (lock TTL, polling, extra commands) | Yes (Facebook) | 18/17/15/13/10/5/3 = **81** | **A** (used only for cold misses) |
| M2.4 Negative caching of 404 (standalone) | RFC 9111 §2 (negative results are cacheable, e.g. 404); Vercel cache status 404 | IETF STD 98 | 2022 | N/A | N/A | No measurements | N/A | Very low | Yes | 15/6/14/11/15/10/5 = **76** | B (merged into M2.1 because it uses the same header mechanism) |
| M2.5 In-process singleflight (Map<key, Promise>) | Go `golang.org/x/sync/singleflight` docs | N/A | N/A | N/A | N/A | No measurements | N/A | Very low | Yes, but only dedupes within 1 instance | 6/4/14/6/12/10/5 = **57** | C |
| M2.6 Vercel Runtime Cache instead of Upstash | Vercel Runtime Cache docs | N/A | 2026 | N/A | N/A | No measurements | Regional | Low | Yes; regional, LRU eviction, item ≤2MB; Hobby 1M read units + 200K write units/month (1 unit = 8KB), paused once the quota runs out | 5/3/12/11/12/9/5 = **57** | C |

### P3 — Resilience

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M3.1 Stale data fallback** (`stale-if-error` at the CDN + long hard TTL in Redis) | RFC 5861; Nishtala et al. §3.2.1 "Stale values"; Azure Circuit Breaker doc (return a cached response on 429) | RFC; NSDI '13 | 2010; 2013 | N/A; "National: USA" | N/A; 1003 | No separate measurements for stale serving | Returns the old copy immediately | Low | Yes | 16/10/15/13/15/9/5 = **83** | **A** |
| **M3.2 Timeout + capped exponential backoff + full jitter, honouring `retry-after`/`x-ratelimit-reset`, ≤2 retries** | Brooker — *Exponential Backoff and Jitter* (AWS Architecture Blog); Brooker — *Timeouts, retries, and backoff with jitter* (Amazon Builders' Library); GitHub best practices | Engineering blog (not peer-reviewed) | 2015; 2019 | N/A | N/A | OCC simulation, 100 contending clients: jitter "reduced our call count by more than half"; Full Jitter does the least work. Example: 5 layers × 3 retries → up to 243× load | Timeout chosen by downstream percentile (e.g. p99.9) | Low | Yes (AWS SDK) | 12/13/15/11/15/9/5 = **80** | **A** |
| M3.3 Hedged / tied requests | Dean & Barroso — *The Tail at Scale* | CACM 56(2) | 2013 | N/A (journal) | 2316 | BigTable benchmark: hedging after 10ms cuts p99.9 from 1,800ms → 74ms with 2% extra requests; tied requests cut p99.9 by ~38% | Very good at large fan-out | Medium | Yes (Google) | 19/18/13/6/4/5/3 = **68** | C — with the GitHub API every hedge consumes extra rate-limit budget; we have only 1 upstream |
| M3.4 Full circuit breaker (Closed/Open/Half-Open) | Azure Architecture Center — Circuit Breaker pattern; Nygard *Release It!* (Not verified) | Vendor docs | 2026 (updated version) | N/A | N/A | No measurements | Fail-fast when Open | Medium–high (state must live in Redis on serverless) | Yes | 10/5/14/9/8/5/3 = **54** | C — the Azure doc states: not suitable when "well-known retry algorithms are sufficient" |
| M3.5 Retry budget (local token bucket) | Amazon Builders' Library (added to the AWS SDK in 2016) | Engineering blog | 2019 | N/A | N/A | No measurements | N/A | Medium (per-instance state) | Yes | 11/6/13/8/9/6/4 = **57** | C |

Additional context (not scored, not a method): Bronson et al., *Metastable Failures in Distributed Systems*, HotOS '21 (CORE A, 80 citations) — detailed content Not verified in this session, only the metadata was verified.

### P4 — Rate limiting our own API

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M4.1 Sliding window counter** (`@upstash/ratelimit` `slidingWindow`) + ephemeral cache + fail-open timeout | Cloudflare — *How we built rate limiting capable of scaling to millions of domains* (2017-06-07); Upstash ratelimit docs | Engineering blog; vendor docs | 2017 | N/A | N/A | 400 million requests from 270,000 sources: 0.003% of requests wrongly allowed/blocked; average error 6%; 1 INCR + 1 GET per request (Cloudflare's version) | Adds 1 Redis round trip; already-blocked identifiers are rejected in-memory | Very low (off-the-shelf library) | Yes | 11/15/15/12/15/10/5 = **83** | **A** |
| M4.2 Token bucket | Tarjan — *Scaling your API with rate limiters* (Stripe, 2017-03-30); Upstash docs | Engineering blog | 2017 | N/A | N/A | No measurements | Upstash: "expensive in computation" | Low | Yes (Stripe + Redis) | 11/7/15/11/14/9/5 = **72** | B |
| M4.3 Fixed window | Upstash docs | Vendor docs | N/A | N/A | N/A | No measurements | Cheapest | Very low | Yes; bursts at window boundaries | 7/5/14/9/15/10/5 = **65** | C |
| M4.4 GCRA | ITU-T I.371 (Not verified — the original source could not be accessed); leaky bucket: Turner, IEEE Communications Magazine 1986 (19 citations per S2) | ITU standard / journal | 1986 | N/A | 19 | Not verified | Not verified | High (hand-written Lua script, `@upstash/ratelimit` does not have it) | Not verified | 10/4/10/11/7/4/3 = **49** | C |
| M4.5 Distributed Rate Limiting (gossip, global token bucket) | Raghavan et al. — *Cloud Control with Distributed Rate Limiting* | SIGCOMM '07 | 2007 | A* | 257 | Figures in the paper: Not verified (only the metadata was verified) | N/A | Very high | Not suitable for serverless with 1 Redis | 19/16/6/8/3/2/2 = **56** | C |

From Stripe (verified): the rate limiter must **fail open** when Redis errors, have a kill switch, and be dark-launched before enforcing.

### P5 — Time Machine

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M5.1 `createdAt`/`pushedAt`/`isArchived` (already in the M1.1 payload) + lazy `GET /repos/{o}/{r}/stargazers/history` for the top‑N repos** | GitHub REST docs (activity/starring); Cuilty & Iyer — GitHub Blog 2026-10-14 | Vendor docs + engineering blog | 2026 | N/A | N/A | `react/react` (~251,000 stars): ~2,511 requests (old endpoint) → ~24 requests (new endpoint); each request holds at most 30 weeks of daily counts | Cost is proportional to repo age, not to star count | Low | Yes but new (2026); required permissions/auth: Not verified | 12/14/13/15/14/9/4 = **81** | **A** |
| M5.2 List stargazers + `application/vnd.github.star+json` (`starred_at`) | GitHub REST docs; Borges & Valente, JSS 2018 (379 citations) study star growth — collection method: Not verified (the abstract does not say) | Vendor docs; JSS | 2018 | N/A | 379 | N/A | 100 stargazers/request | Medium | **No** — docs: from 07/2026 admins + collaborators only; the 40,000-star ceiling (400 pages) has only a third-party source (star-history.com), GitHub docs: Not verified | 12/8/5/3/2/5/2 = **37** | C |
| M5.3 GH Archive + BigQuery (`WatchEvent`, `ForkEvent`) | gharchive.org; GitHub event types docs; Gousios — *The GHTorrent dataset and tool suite* (MSR 2013, CORE A, 620 citations) is the academic precedent for event mirroring | Public dataset | 2011– | N/A | N/A | No measurements | Batch, not realtime | High (GCP project, periodic job, storing results) | Yes; data from 2011-02-12, updated hourly, 1TB of free queries/month | 14/8/12/8/5/3/2 = **52** | C |
| M5.4 Periodic self-snapshot (cron → Redis) | No academic source | N/A | N/A | N/A | N/A | N/A | N/A | Medium | History exists only from the day snapshots start; 250MB Redis | 5/3/10/6/8/6/3 = **41** | C |
| M5.5 Pure simulation (interpolate stars from `createdAt` → now) | No source | N/A | N/A | N/A | N/A | N/A | 0 calls | Very low | Fake data → must be labelled "simulated" | 4/2/8/12/15/10/5 = **56** | C (used only as a labelled fallback) |

Time Machine data classification:

| Data | Really obtainable? | Source |
|---|---|---|
| Planet birth date (`createdAt`), last push, archived | Yes, 0 extra calls | GraphQL `Repository` (fields verified) |
| Stars by week/day | Yes | `/stargazers/history` (≤30 weeks/page, ≤100 pages) |
| Identity + timestamp of each star | No (except for repos where you are admin/collaborator) | Restricted since 07/2026 |
| Contributions by day | Yes | GraphQL `contributionsCollection(from,to).contributionCalendar.weeks.contributionDays{date,contributionCount}`; 1-year span limit per call: Not verified |
| Forks over time | Not verified (the list forks endpoint and its limits have not been checked) → default: labelled simulation, or GH Archive `ForkEvent` (Phase 4) |
| Past unstars | No — requires snapshots or GH Archive | — |

## 3. Verification log

| Item | Where checked | Result |
|---|---|---|
| REST rate limits, secondary limits, headers | docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api | OK |
| GraphQL point formula, node limit, timeout 10s | docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api | OK |
| Conditional request, 304 does not count against the limit, sequential calls | docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api | OK |
| Pagination (`link` header, `per_page` max 100) | docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api | OK |
| GraphQL fields `Repository.*`, `User.repositories` args, `ContributionCalendar*` | docs.github.com/en/graphql/reference/repos, /users | OK. `StargazerEdge.starredAt`: **Not verified** (page was truncated). `RepositoryOrderField` (e.g. `STARGAZERS`): **Not verified**. Whether GraphQL supports ETag/304: **Not verified** |
| Star history endpoint, stargazers restriction | docs.github.com/en/rest/activity/starring; blog.github.com (Cuilty & Iyer, 2026-10-14); star-history.com (2026-09-05) | OK. Auth requirement of the history endpoint: **Not verified**. 40,000 ceiling: third-party source only |
| XFetch: title, authors, venue, algorithm, experiments | Read the PDF directly, vldb.org/pvldb/vol8/p886-vattani.pdf pages 886–893 | OK. Official code repo: N/A (not found in the pages read; pages 894+ not read) |
| Scaling Memcache: metadata + the 17K/s→1.3K/s figure | usenix.org presentation page + PDF pages 388–389 | OK. DOI: N/A (USENIX does not issue one on the page) |
| Tail at Scale: authors, DOI, hedged request figures | PDF barroso.org/publications/TheTailAtScale.pdf pages 74–78 (cacm.acm.org returned 403) | OK. Last page of the article: **Not verified** |
| RFC 5861, RFC 9111 | rfc-editor.org | OK. The RFCs' DOIs are not shown on the page: **Not verified**. List of heuristically cacheable statuses (RFC 9110 §15.1): **Not verified** (RFC 9110 was not fetched) |
| AWS jitter blog | aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter (curl, read the article text) + repo aws-samples/aws-arch-backoff-simulator (Apache-2.0) | OK. The formulas are images so they cannot be quoted verbatim |
| Builders' Library | builder.aws.com (redirect from aws.amazon.com/builders-library) | OK |
| Cloudflare, Stripe, Upstash ratelimit (algorithms, features) | blog.cloudflare.com, stripe.com/blog/rate-limiters, upstash.com/docs | OK. Author of the Cloudflare post: **Not verified**. Number of Redis commands per Upstash check: **Not verified** |
| Vercel CDN cache, Runtime Cache, `after()`/`waitUntil`, Hobby limits | vercel.com/docs (updated 11–12/2026) | OK. Whether Vercel CDN does request collapsing on concurrent MISSes: **Not verified** |
| Upstash free tier | upstash.com/pricing/redis | OK (250MB vs 256MB contradict each other on the page itself) |
| Azure circuit breaker | learn.microsoft.com | OK |
| Citation counts | Semantic Scholar Graph API | OK for 10 papers. *Six Million (Suspected) Fake Stars* (ICSE'26): repeated 429 → **Not verified**; whether this paper uses GH Archive is also **Not verified** → not used as evidence |
| CORE rank | portal.core.edu.au (CORE2023) | VLDB A*, SIGCOMM A*, ICSE A*, MSR A, SANER A, ICSA A, ICSME A, HotOS A, USENIX ATC A. NSDI shows "National: USA" (not A*/A/B/C). Journals (CACM, JSS, IEEE Comm. Mag.) are not in the conference table → N/A |
| Google Scholar | Not queried | **Not verified** for every paper |
| GCRA / ITU-T I.371; Nygard *Release It!*; Hystrix | The original sources could not be fetched | **Not verified** |

## 4. Recommended methods + repo mapping

Ordered by request layer: CDN → rate limit → Redis → GitHub.

```
Browser ──> Vercel CDN (M2.1: s-maxage/SWR/SIE, 404 negative)
              │ MISS/STALE
              v
        Route Handler ──> enforceRateLimit (M4.1)
              │
              v
        getOrRevalidate (M2.2 XFetch + M2.3 lock on cold + M3.1 stale fallback)
              │ recompute
              v
        githubFetch (M3.2 timeout/backoff/jitter, gate on x-ratelimit-reset)
              │
              v
        GitHub GraphQL (M1.1) / REST star history (M5.1)
```

### R1 — M2.1 CDN cache with SWR + stale-if-error (87, A) — Phase 1

- **Problem:** every galaxy view runs a function + Redis + (possibly) GitHub; the Hobby/Upstash quotas are finite.
- **Evidence:** RFC 5861 defines the two directives; Vercel docs confirm support for both, that 404 is cacheable, and that a HIT does not need to run the function.
- **Location:** `apps/web/app/api/galaxy/[username]/route.ts: GET()`, likewise for `repos`, `planet/[owner]/[repo]`, `timeline/[username]`, `og/[username]`; helper `apps/web/app/api/_lib/cache-headers.ts: cacheControl(kind)`.
- **Steps:**
  1. Return `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800` for 200 (the TTL values are Estimated and need tuning via benchmark).
  2. 404 for a non-existent user: `s-maxage=300` (short negative cache so a newly created user does not get stuck).
  3. 5xx/429 errors from GitHub with no stale copy: `Cache-Control: no-store` (do not cache errors).
  4. Normalise `username` to lowercase (308 redirect) so the cache key is not fragmented. Assumes GitHub usernames are case-insensitive — not verified in this session.
  5. Do not read cookies / do not set `Set-Cookie` / no `Vary: Cookie` on these routes (Vercel's cacheability conditions).
- **Expected benefit:** most repeated requests never touch the function/Redis/GitHub — *Estimated impact*; the "<1s cached galaxy load" KPI depends mainly on this layer.
- **Risks/trade-offs:** data is stale by at most `s-maxage + SWR`; the cache is per region and best-effort, so sparse traffic still MISSes; a CDN HIT bypasses the rate limiter (acceptable because it costs no origin resources). Cost: $0. Maintenance: close to 0.

### R2 — M1.1 GraphQL, one query per page (86, A) — Phase 1

- **Problem:** REST needs 1 user call + ⌈N/100⌉ repos calls + N `/languages` calls.
- **Evidence:** SANER 2019 (94%/99% size reduction, median); GitHub docs: cost = number of connection requests / 100.
- **Location:** `packages/github-sdk/repositories.ts: fetchUserGalaxy(username, {maxRepos})`, `paginateRepositories(login, cursor)`; `packages/github-sdk/contributions.ts: fetchContributionCalendar(login, from, to)`; query strings live alongside in `packages/github-sdk/queries.ts`; validated with `packages/galaxy-schema`.
- **Steps:**
  1. Query: `user(login){ followers{totalCount} repositories(first:100, after:$cursor, ownerAffiliations:[OWNER], privacy:PUBLIC, orderBy:…){ totalCount pageInfo{hasNextPage endCursor} nodes{ name stargazerCount forkCount isArchived isFork createdAt pushedAt primaryLanguage{name color} languages(first:5){ totalSize edges{ size node{name} } } } } }`.
  2. Cost estimate per the docs formula: 1 (user) + 1 (repositories) + 100 (languages) = 102 → ~1 point/page; a user with 1,000 repos ≈ 10 points — *Estimated impact*, must be measured with the `x-ratelimit-used` header.
  3. Paginate **sequentially** (GitHub's recommendation), stopping at `maxRepos` (default 1,000, matching the 1000+ planets KPI); the rest is lazy via `/api/galaxy/:username/repos?cursor=`.
  4. The first page is returned to the client right away (the galaxy renders the 100 brightest planets), later pages are loaded progressively with TanStack Query `useInfiniteQuery`.
  5. Token: 1 fine-grained PAT, read-only public, in server env only (`GITHUB_TOKEN`), no `NEXT_PUBLIC_` prefix, never logged, never returned in a response.
- **Expected benefit:** ~10 round trips instead of ~1,000+ for a user with 1,000 repos — *Estimated impact* (derived from the API structure, not a benchmark).
- **Risks:** a heavy query can hit the 10s timeout and have extra points deducted → keep `languages(first:5)`, lower `first` to 50 on timeout; 1 PAT = 5,000 points/h shared by every visitor (R1+R3 relieve the pressure). Cost $0.

### R3 — M2.2 XFetch + M2.3 lock on cold miss + M3.1 stale fallback in `getOrRevalidate()` (86 / 81 / 83, A) — Phase 1 (XFetch + stale), Phase 2 (lock)

- **Problem:** a hot key expires → many function instances call GitHub at once (stampede) → the rate limit is burned; GitHub errors → blank page.
- **Evidence:** VLDB 2015 (no stampede >8 on the Goodreads trace, β=1, no tuning by request rate needed); NSDI 2013 (17K/s → 1.3K/s; stale values are acceptable for most applications); RFC 5861.
- **Location:** `packages/github-sdk/cache.ts`:
  - `getOrRevalidate<T>(key, loader, {softTtl, hardTtl, beta = 1}): Promise<{value: T, stale: boolean}>`
  - `shouldRefreshEarly(now, expiry, delta, beta, rand = Math.random)` — pure function, easy to test
  - `withLock(key, ttlSec, fn)` — `SET lock:{key} 1 NX EX 15`
- **Steps:**
  1. Store `{value, delta, softExpiry}` in 1 Redis key, physical TTL = `hardTtl` (e.g. soft 1h, hard 7d — Estimated).
  2. Read with 1 `GET`. If there is a value and `now − delta·β·ln(rand()) < softExpiry` → return the value (fresh).
  3. If there is a value but the XFetch condition fires or `softExpiry` has passed → **return the old value immediately** and refresh inside `after()` from `next/server` (Next.js ≥15.1, Vercel docs) — combining XFetch with origin-side SWR.
  4. No value (cold): `withLock`; instances that lose the lock wait briefly (e.g. 3 times × 300ms) and re-read the cache, then load themselves if that runs out (fail-open).
  5. `loader` throws/times out while an old value still exists → return `{stale: true}`, the route adds the header `X-GitGalaxy-Stale: 1` and the UI shows a "stale data" badge.
  6. Negative entry: store `{notFound: true}` with a 10-minute TTL.
  7. Measure `delta` = the actual `loader` duration, recorded on every recompute (exactly as in the paper's Figure 3).
- **Expected benefit:** the number of concurrent recomputes per expiry drops to ~1–2 (per the paper, under their trace conditions); for GitGalaxy traffic this is an *Estimated impact*.
- **Risks/trade-offs:** XFetch refreshes slightly earlier than the TTL (a few extra GitHub calls); the lock adds 1–2 commands/cold miss plus complexity → enable it only when the benchmark shows real cold stampedes; the galaxy payload is large relative to 250MB of Redis → store a compact schema, not the raw GraphQL. Cost: each origin request ≈ 1 GET (+1 SET on refresh) out of the 500K/month quota.

### R4 — M3.2 Timeout + full-jitter backoff + gate on rate-limit reset (80, A) — Phase 1

- **Problem:** GitHub is slow/temporarily failing; retrying the wrong way drains the budget or gets you banned.
- **Evidence:** AWS (jitter cuts the number of calls by more than half at 100 clients; stacked retries across layers multiply load); GitHub docs (wait for `retry-after` / `x-ratelimit-reset`, otherwise ≥1 minute).
- **Location:** `packages/github-sdk/client.ts: githubFetch(request, {timeoutMs, maxRetries = 2})`, `backoffDelay(attempt, base, cap, rand)`, `readRateLimit(headers)`.
- **Steps:**
  1. `AbortSignal.timeout(timeoutMs)`; start at 8s (below GitHub's 10s timeout — Estimated), then set it from the measured p99.9.
  2. Retry only network errors/5xx; `sleep = random(0, min(cap, base·2^attempt))`; retry at **a single layer only** (disable the default retries of Octokit/TanStack Query on the server for this call).
  3. 403/429: no retry within the request; write `gh:blocked_until = retry-after | x-ratelimit-reset` to Redis (1 SET with EX). Every instance checks this key before calling GitHub → if it is still valid, go straight to the stale branch (R3). This is a minimal circuit breaker driven by GitHub's own signals, with no state machine needed.
  4. When `x-ratelimit-remaining` is low (e.g. <10%): serve only stale for keys that already exist, prioritising the budget for galaxies that have never been cached.
- **Expected benefit:** bounds tail latency at `timeout × (1 + retries)`; does not violate GitHub's policy — *Estimated impact*.
- **Risks:** a timeout that is too short increases false errors; 1 extra Redis GET to read the gate (can be merged via `MGET` with the cache key). Cost $0.

### R5 — M4.1 Sliding window rate limit (83, A) — Phase 1

- **Problem:** a bot scans `/api/galaxy/*` with random usernames → every request is a MISS → burns the GitHub + Redis budget.
- **Evidence:** Cloudflare (0.003% wrong on 400M requests); Stripe (fail open, dark launch); Upstash (ephemeral cache blocks in-memory, timeout → let through).
- **Location:** `apps/web/app/api/_lib/rate-limit.ts: enforceRateLimit(request, bucket)`; called at the top of every Route Handler that can MISS.
- **Steps:**
  1. `new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, '60 s'), ephemeralCache: new Map(), timeout: 1000 })` declared outside the handler (the threshold is Estimated).
  2. Identifier = IP (`ipAddress(request)` from `@vercel/functions`); a separate, stricter bucket for expensive routes (`/api/compare`, `/api/timeline`).
  3. Over the threshold → 429 + `Retry-After`, `Cache-Control: no-store`.
  4. Run in log-only mode for 1 week before enforcing (dark launch).
  5. Check the rate limit only on a Redis cache MISS if commands need to be saved (read the cache first, limit afterwards) — trade-off: a bot reading already-cached keys is not limited, which is harmless.
- **Expected benefit:** an upper bound on the number of GitHub calls 1 IP can cause per minute — *Estimated impact*.
- **Risks:** shared IPs (NAT, schools) get blocked by mistake; each check costs Upstash commands (how many: Not verified) → measure in practice. Cost: within 500K commands/month if R1 works.

### R6 — M5.1 Two-tier Time Machine (81, A) — Phase 2

- **Problem:** GitHub has no "state at time T"; the stargazer list has been locked down.
- **Evidence:** GitHub docs + GitHub Blog (2,511 → 24 requests for ~251k stars).
- **Location:** `packages/github-sdk/repositories.ts: fetchStarHistory(owner, repo, {maxPages})`; `apps/web/app/api/timeline/[username]/route.ts`; pure function `packages/galaxy-engine/generators/timeline.ts: buildTimeline(repos, starHistories)`.
- **Steps:**
  1. Tier 1 (0 extra calls): a planet appears at `createdAt` and "dies" when `isArchived`; its size at T is linearly interpolated from 0 → `stargazerCount` and **labelled `simulated: true`**.
  2. Tier 2 (lazy): for the top‑N repos by stars (N=10, Estimated), call `/stargazers/history` sequentially and accumulate each week's `total` → a real curve, `simulated: false`. Stop early on reaching the `createdAt` week.
  3. Cache star history with a long soft TTL (24h) because the past does not change; only page 1 (the most recent 30 weeks) needs refreshing.
  4. Apply the formula `R = Rmin + k·log10(1+stars_T)` on the client from the accumulated series.
  5. Forks/moons over time: labelled simulation until a data source can be verified (see the unverified items).
- **Expected benefit:** a real timeline for the large planets at a cost of ~⌈repo age (weeks)/30⌉ requests/repo — derived from the docs; e.g. a 10-year-old repo ≈ 18 requests (*Estimated impact*).
- **Risks:** new endpoint (2026), may change; returns 422 when "validation failed or spammed"; "week and day boundaries are not guaranteed to align with UTC"; historical unstars are not reflected. Cost $0.

### Not recommended (and why)

- Hedged requests (68, C): very strong evidence, but meant for fan-out across many replicas; here it increases rate-limit consumption.
- Full circuit breaker (54, C): R4 step 3 is sufficient; a distributed state machine on serverless is over-engineering for a solo dev.
- Queue/worker, Postgres, GH Archive pipeline (52, C): violate the $0 + simplicity constraints; left for Phase 4.
- Octokit throttling plugin (61, C): useful for scripts running in 1 process, does not share state between instances without adding Bottleneck + Redis.

### Phase

| Phase | Contents |
|---|---|
| 1 — Quick wins | R1, R2, R3 (XFetch + stale, no lock yet), R4, R5 |
| 2 — Architecture | R3 cold-miss lock (if the benchmark shows it is needed), R6 |
| 3 — Advanced | M1.2 ETag/304 for `/api/planet/:owner/:repo` and page 1 of star history; token bucket if bursts are needed; consider Runtime Cache instead of Upstash |
| 4 — Experimental | GH Archive/BigQuery for fork/unstar history; per-visitor GitHub App/OAuth token |

## 5. Benchmark plan

Tools: Vitest (unit + simulation with fake timers and an injected `rand`), an HTTP load-test script (k6 or autocannon) run against a preview deployment, GitHub mocked by a fake server with configurable latency + rate limit (no load is fired at the real GitHub).

| Variant | Configuration |
|---|---|
| Baseline | REST (user + repos + languages per repo), no cache, no retry policy |
| A | GraphQL (R2), no cache |
| B | A + plain Redis TTL (no XFetch, no stale) |
| C | B + XFetch + stale fallback (R3) |
| D | C + CDN headers (R1) |
| E | D + cold-miss lock (M2.3) |

| Metric | How to measure |
|---|---|
| Latency p50/p95/p99 of `/api/galaxy/:username` (cold, warm-Redis, CDN HIT) | Load test; split by the `x-vercel-cache` header |
| GitHub API calls / points per galaxy | Counted at the mock server; against the real API read `x-ratelimit-used` before/after |
| Stampede size (number of concurrent recomputes when 1 key expires) | Mock: N concurrent clients, key expires midway; compare B vs C vs E — repeating the experiment in the style of Figures 4–5 of the XFetch paper |
| Cache hit ratio (CDN, Redis) | `x-vercel-cache`; counter inside `getOrRevalidate` |
| Error rate and stale rate when GitHub fails 100% for 5 minutes | Mock returns 500/429; D is expected to return 200 stale |
| Rate limiter error | Fire at exactly the threshold ±10%, count wrongly allowed/blocked |
| Redis commands / request, cost / request | Upstash console; compared with 500K/month |
| Time Machine: requests / repo, timeline build time | Count `/stargazers/history` calls by repo age |

Test set: users with 10 / 100 / 1,000 / 3,000+ repos; non-existent user; load of 1, 10, 100 concurrent on the same username and on random usernames.

Acceptance criteria (targets, not results): CDN HIT p95 <1s; ≤~10 GitHub points for a 1,000-repo galaxy; stampede size ≤2 in variant C; 0 5xx errors reaching users when GitHub is down and a cache entry exists.

Minimal self-check shipped with the code: unit tests for `shouldRefreshEarly()` (rand=1 → no refresh before expiry; rand→0 → refresh; always refresh after expiry) and `backoffDelay()` (never exceeds `cap`).

## 6. References

| # | Title | Authors | Year | Venue | CORE | Citations (S2, 2026-12-22) | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Optimal Probabilistic Cache Stampede Prevention | Andrea Vattani, Flavio Chierichetti, Keegan Lowenstein | 2015 | PVLDB 8(8), pp. 886– (VLDB 2015) | A* (VLDB) | 4 | 10.14778/2757807.2757813 | https://www.vldb.org/pvldb/vol8/p886-vattani.pdf | N/A | 1-week goodreads.com trace + synthetic bursts | XFetch: exponentially distributed early expiration, proven optimal, β=1 by default |
| 2 | Scaling Memcache at Facebook | Nishtala, Fugal, Grimm, Kwiatkowski, Lee, Li, McElroy, Paleczny, Peek, Saab, Stafford, Tung, Venkataramani | 2013 | NSDI '13, pp. 385–398 | "National: USA" (CORE2023) | 1003 | N/A | https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala | Not verified | Facebook production: 17K/s → 1.3K/s peak DB queries | Leases against stale sets + thundering herd; stale values |
| 3 | The Tail at Scale | Jeffrey Dean, Luiz André Barroso | 2013 | CACM 56(2), pp. 74– (last page: Not verified) | N/A | 2316 | 10.1145/2408776.2408794 | https://www.barroso.org/publications/TheTailAtScale.pdf | N/A | BigTable: p99.9 1,800ms → 74ms with 2% extra requests | Hedged/tied requests, tail-tolerance |
| 4 | Migrating to GraphQL: A Practical Assessment | Gleison Brito, Thais Mombach, Marco Tulio Valente | 2019 | SANER 2019 | A | 63 | 10.1109/SANER.2019.8667986 | https://arxiv.org/abs/1906.07535 | Not verified | 7 systems: −94% fields, −99% bytes (median) | Quantifies the benefits of GraphQL over REST |
| 5 | REST vs GraphQL: A Controlled Experiment | Gleison Brito, Marco Tulio Valente | 2020 | ICSA 2020 | A | 62 | 10.1109/ICSA47634.2020.00016 | arXiv 2003.04761 | Not verified | Not verified (metadata checked only) | Compares the effort of writing queries |
| 6 | What's in a GitHub Star? Understanding Repository Starring Practices in a Social Coding Platform | Hudson Borges, Marco Tulio Valente | 2018 | Journal of Systems and Software | N/A | 379 | 10.1016/j.jss.2018.09.016 | https://arxiv.org/abs/1811.07643 | Not verified | Survey of 791 devs; the 5,000 most-starred repos; 4 growth patterns | Star growth patterns (reference for the simulation) |
| 7 | Understanding the Factors That Impact the Popularity of GitHub Repositories | Hudson Borges, Andre Hora, Marco Tulio Valente | 2016 | ICSME 2016 | A | 369 | 10.1109/ICSME.2016.31 | arXiv 1606.04984 | Not verified | Not verified | Context; not used as primary evidence |
| 8 | The GHTorrent Dataset and Tool Suite | Georgios Gousios | 2013 | MSR 2013 | A | 620 | 10.1109/MSR.2013.6624034 | Not verified | Not verified | Not verified | Precedent for mirroring GitHub events |
| 9 | Cloud Control with Distributed Rate Limiting | Raghavan, Vishwanath, Ramabhadran, Yocum, Snoeren | 2007 | SIGCOMM '07 | A* | 257 | 10.1145/1282380.1282419 | Not verified | Not verified | Not verified | Distributed rate limiting (not applied) |
| 10 | Metastable Failures in Distributed Systems | Bronson, Aghayev, Charapko, Zhu | 2021 | HotOS '21 | A | 80 | 10.1145/3458336.3465286 | Not verified | N/A | Not verified | Retry storm context |
| 11 | New Directions in Communications (or Which Way to the Information Age?) | J. Turner | 1986 | IEEE Communications Magazine | N/A | 19 | 10.1109/MCOM.1986.1092946 | Not verified | N/A | N/A | Leaky bucket (origin) |
| 12 | RFC 5861 — HTTP Cache-Control Extensions for Stale Content | Mark Nottingham | 2010 | RFC (Informational, Independent Submission) | N/A | N/A | Not verified | https://www.rfc-editor.org/rfc/rfc5861.html | N/A | N/A | `stale-while-revalidate`, `stale-if-error` |
| 13 | RFC 9111 — HTTP Caching | R. Fielding, M. Nottingham, J. Reschke (eds.) | 2022 | IETF Standards Track, STD 98 | N/A | N/A | Not verified | https://www.rfc-editor.org/rfc/rfc9111.html | N/A | N/A | Validation/304, `s-maxage`, stale serving, negative caching |
| 14 | Exponential Backoff and Jitter | Marc Brooker | 2015 | AWS Architecture Blog | N/A | N/A | N/A | https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ | https://github.com/aws-samples/aws-arch-backoff-simulator | OCC simulation: calls cut by more than half at 100 clients | Full/Equal/Decorrelated jitter |
| 15 | Timeouts, retries, and backoff with jitter | Marc Brooker | 2019 | Amazon Builders' Library | N/A | N/A | N/A | https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter | N/A | N/A | Choosing timeouts by percentile, single-layer retries, token bucket retry |
| 16 | How we built rate limiting capable of scaling to millions of domains | Not verified (Cloudflare) | 2017 | Cloudflare Blog | N/A | N/A | N/A | https://blog.cloudflare.com/counting-things-a-lot-of-different-things/ | N/A | 400M requests / 270,000 sources: 0.003% wrong | Approximate sliding window counter |
| 17 | Scaling your API with rate limiters | Paul Tarjan | 2017 | Stripe Engineering Blog | N/A | N/A | N/A | https://stripe.com/blog/rate-limiters | https://gist.github.com/ptarjan/e38f45f2dfe601419ca3af937fff574d | N/A | Token bucket on Redis, fail open, dark launch |
| 18 | From 2,500 requests to 24: rebuilding star history without the stargazers | Taylor Cuilty, Sarita Iyer | 2026 | GitHub Blog (Engineering) | N/A | N/A | N/A | https://github.blog/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/ | N/A | ~2,511 → ~24 requests (react/react) | Star history endpoint |
| 19 | GitHub Docs: REST rate limits; GraphQL rate & query limits; REST best practices; pagination; starring; GraphQL reference (repos, users); event types | GitHub | 2026 (accessed) | Official docs | N/A | N/A | N/A | https://docs.github.com | N/A | N/A | All the constraints in section 1 |
| 20 | Vercel Docs: CDN Cache; Runtime Cache; `@vercel/functions`; Hobby plan | Vercel | 2026 | Official docs | N/A | N/A | N/A | https://vercel.com/docs/caching/cdn-cache | N/A | N/A | Cacheability conditions, SWR/SIE, `after()` |
| 21 | Upstash Docs: Ratelimit algorithms & features; Redis pricing | Upstash | 2026 (accessed) | Official docs | N/A | N/A | N/A | https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms | Not verified | N/A | Sliding window, ephemeral cache, timeout fail-open, free quota |
| 22 | Circuit Breaker pattern | Microsoft (Azure Architecture Center) | 2026 (updated version) | Official docs | N/A | N/A | N/A | https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker | N/A | N/A | 3 states; when not to use it |
| 23 | GH Archive | gharchive.org | 2011– | Public dataset | N/A | N/A | N/A | https://www.gharchive.org/ | Not verified | N/A | Public timeline since 2011-02-12, BigQuery, updated hourly |
| 24 | octokit/plugin-throttling.js | Octokit | N/A | README (MIT) | N/A | N/A | N/A | https://github.com/octokit/plugin-throttling.js | (itself) | N/A | Throttling per best practice; clusters need Redis |
| 25 | The New GitHub Star History API | star-history.com | 2026 | Third-party blog (used only for the 40,000 figure) | N/A | N/A | N/A | https://www.star-history.com/blog/new-github-star-history-api | N/A | N/A | The old endpoint's 400-page / 40,000-star ceiling |
