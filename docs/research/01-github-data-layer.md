# 01 — GitHub Data Layer (`packages/github-sdk`, `apps/web/app/api/*`)

> Ngày research: 2026-12-22. Repo greenfield (chỉ có spec). Mọi con số không trích từ nguồn đều ghi rõ **"Estimated impact"**.
> Citation count: Semantic Scholar Graph API (`api.semanticscholar.org`), truy vấn 2026-12-22. CORE rank: `portal.core.edu.au`, bộ CORE2023, truy vấn 2026-12-22.
> Trường nào không kiểm chứng được ghi nguyên văn **"Chưa xác minh được"**.

## 1. Problems

| # | Vấn đề | Ràng buộc đã xác minh từ nguồn |
|---|---|---|
| P1 | GitHub rate limit khi nhiều visitor mở galaxy | REST: 60 req/h unauth (theo IP), 5.000 req/h với PAT; secondary: ≤100 concurrent (chung REST+GraphQL), ≤900 points/phút REST, ≤2.000 points/phút GraphQL, ≤90s CPU/60s. GraphQL: 5.000 points/h/user; cost = (tổng số request cần cho mỗi connection) / 100, làm tròn, tối thiểu 1; ≤500.000 node/call; `first`/`last` trong 1–100; timeout 10s và bị trừ thêm point khi timeout. 304 từ conditional request không tính vào primary limit **nếu** request có `Authorization` hợp lệ. GitHub khuyến nghị gọi **tuần tự**, không song song. (docs.github.com) |
| P2 | Caching: TTL, SWR, CDN, stampede, negative cache | Vercel CDN cache response của Function khi có `s-maxage`; hỗ trợ `stale-while-revalidate`, `stale-if-error`; cache được status `200, 404, 410, 301, 302, 307, 308`; request không được có `Authorization`; response ≤10MB; cache theo region, best-effort (có thể bị evict). Upstash Redis free: 500K commands/tháng, 250MB (bảng so sánh ghi 256MB), request ≤10MB, 1 database. Vercel Hobby: 1.000.000 function invocations, 4 CPU-hrs Active CPU, 1.000.000 CDN requests, 100GB Fast Data Transfer / tháng; function max 300s. |
| P3 | Resilience khi gọi API ngoài | GitHub: khi bị limit phải chờ `retry-after` / `x-ratelimit-reset`, nếu không có thì chờ ≥1 phút rồi exponential backoff; tiếp tục gọi khi đang bị limit có thể bị ban integration. |
| P4 | Bảo vệ API của chính mình | Serverless không có state trong process → counter phải nằm ở Redis; mỗi lần check tốn command trong quota 500K/tháng. |
| P5 | Time Machine | **Thay đổi lớn năm 2026:** GitHub giới hạn danh sách stargazer/watcher cho admin + collaborator (docs ghi "In July 2026"; GitHub Blog ghi ngày 22/07). Endpoint mới `GET /repos/{owner}/{repo}/stargazers/history` trả star count theo tuần/ngày, `per_page` max 30 (tuần), `page` max 100. |

## 2. Candidate methods

Thang điểm: Scientific 20 · Experimental 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C <70. Chỉ đề xuất S/A.

Chi tiết điểm ghi theo thứ tự `Sci/Exp/Prod/Perf/Compat/Simpl/Maint`.

### P1 — Lấy user + repos + languages với ít round trip

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M1.1 GraphQL 1 query/trang** (`user.repositories(first:100)` kèm `languages`, `stargazerCount`, `forkCount`, `isArchived`, `createdAt`, `pushedAt`), cursor pagination tuần tự | Brito, Mombach, Valente — *Migrating to GraphQL: A Practical Assessment*; Brito & Valente — *REST vs GraphQL: A Controlled Experiment*; GitHub GraphQL docs | SANER; ICSA | 2019; 2020 | A; A | 63; 62 | JSON trả về giảm 94% số field và 99% số byte (median, 7 hệ thống) — abstract arXiv 1906.07535 | Paper không đo latency. 1 round trip/100 repo — Estimated impact | Thấp | Có (API chính thức) | 15/15/15/14/15/8/4 = **86** | **A** |
| M1.2 REST + conditional request (`ETag`/`If-None-Match`, 304 không tính limit khi có auth) | GitHub REST best practices; RFC 9111 §4.3 | IETF Standards Track (STD 98) | 2022 | N/A | N/A | Không có số đo trong nguồn | N/A | Trung bình (lưu ETag; N+1 call cho `/languages` từng repo) | Có | 14/8/15/10/11/6/4 = **68** | C |
| M1.3 `@octokit/plugin-throttling` (Bottleneck) | README chính thức octokit (MIT) | N/A | N/A | N/A | N/A | Không có số đo | N/A | Thấp ở 1 process; multi-instance cần Bottleneck + Redis (`redis`/`ioredis`) | Có, nhưng state in-memory không chia sẻ giữa các serverless instance | 8/5/14/8/12/9/5 = **61** | C |
| M1.4 GitHub App installation token / OAuth token của visitor để nhân budget | GitHub rate-limit docs (installation: 5.000/h, +50/h mỗi repo >20, trần 12.500) | N/A | N/A | N/A | N/A | Không có số đo | N/A | Cao (OAuth flow, lưu token) | Có | 10/5/14/12/10/5/3 = **59** | C |

Nhận xét: M1.2 không đủ điểm làm chiến lược chính (REST cần 1 call `/languages` mỗi repo → 1.000 repo ≈ 1.000+ call) nhưng hữu ích cho endpoint đơn lẻ; xem Phase 3 ở mục 4.

### P2 — Caching & stampede

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M2.1 CDN cache: `s-maxage` + `stale-while-revalidate` + `stale-if-error`** (kèm negative cache 404) | RFC 5861 (Nottingham); RFC 9111; Vercel CDN Cache docs | RFC Informational; IETF STD 98; vendor docs | 2010; 2022 | N/A | N/A | Không có benchmark trong nguồn | HIT phục vụ tại region, không chạy function (Vercel docs) | Rất thấp (1 header) | Có | 17/10/15/15/15/10/5 = **87** | **A** |
| **M2.2 XFetch — probabilistic early expiration** trên Redis | Vattani, Chierichetti, Lowenstein — *Optimal Probabilistic Cache Stampede Prevention* | PVLDB 8(8) / VLDB 2015 | 2015 | A* (VLDB) | 4 (Semantic Scholar — có vẻ thấp bất thường; Google Scholar: Chưa xác minh được) | Trace thật 1 tuần của goodreads.com (n≈140, recompute 10s): với Exp(λ=1) "most stampedes have size 1 … or 2, and no stampede is larger than 8"; uniform (kiểu Perl CHI) trung bình ~10, có lúc ≥20. Recompute 1 phút (n≈840): không stampede nào >10, uniform vượt 80 và 50 | Early-expiration gap O(log n) × Δ | Thấp (1 công thức, không lock) | Paper nêu Perl CHI/Drupal dùng bản uniform; adoption của bản Exp: Chưa xác minh được | 19/17/10/12/14/9/5 = **86** | **A** |
| **M2.3 Lease / lock trên cache miss** (`SET NX EX`) | Nishtala et al. — *Scaling Memcache at Facebook* | NSDI '13 | 2013 | CORE2023 ghi "National: USA" | 1003 | Peak DB query rate 17K/s → 1.3K/s với lease (token cấp 1 lần/10s/key), §3.2.1 | Client thua lease chờ ngắn rồi retry | Trung bình (lock TTL, polling, thêm command) | Có (Facebook) | 18/17/15/13/10/5/3 = **81** | **A** (chỉ dùng cho cold miss) |
| M2.4 Negative caching 404 (riêng) | RFC 9111 §2 (cache được negative result, ví dụ 404); Vercel cache status 404 | IETF STD 98 | 2022 | N/A | N/A | Không có số đo | N/A | Rất thấp | Có | 15/6/14/11/15/10/5 = **76** | B (gộp vào M2.1 vì cùng cơ chế header) |
| M2.5 In-process singleflight (Map<key, Promise>) | Go `golang.org/x/sync/singleflight` docs | N/A | N/A | N/A | N/A | Không có số đo | N/A | Rất thấp | Có, nhưng chỉ dedupe trong 1 instance | 6/4/14/6/12/10/5 = **57** | C |
| M2.6 Vercel Runtime Cache thay Upstash | Vercel Runtime Cache docs | N/A | 2026 | N/A | N/A | Không có số đo | Regional | Thấp | Có; regional, LRU eviction, item ≤2MB; Hobby 1M read unit + 200K write unit/tháng (1 unit = 8KB), hết quota thì bị pause | 5/3/12/11/12/9/5 = **57** | C |

### P3 — Resilience

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M3.1 Fallback stale data** (`stale-if-error` ở CDN + hard-TTL dài ở Redis) | RFC 5861; Nishtala et al. §3.2.1 "Stale values"; Azure Circuit Breaker doc (trả cached response khi 429) | RFC; NSDI '13 | 2010; 2013 | N/A; "National: USA" | N/A; 1003 | Không có số đo riêng cho stale serving | Trả ngay bản cũ | Thấp | Có | 16/10/15/13/15/9/5 = **83** | **A** |
| **M3.2 Timeout + capped exponential backoff + full jitter, tôn trọng `retry-after`/`x-ratelimit-reset`, ≤2 lần retry** | Brooker — *Exponential Backoff and Jitter* (AWS Architecture Blog); Brooker — *Timeouts, retries, and backoff with jitter* (Amazon Builders' Library); GitHub best practices | Engineering blog (không peer-review) | 2015; 2019 | N/A | N/A | Mô phỏng OCC, 100 client tranh chấp: jitter "reduced our call count by more than half"; Full Jitter ít work nhất. Ví dụ 5 tầng × 3 retry → tới 243× tải | Timeout chọn theo percentile downstream (ví dụ p99.9) | Thấp | Có (AWS SDK) | 12/13/15/11/15/9/5 = **80** | **A** |
| M3.3 Hedged / tied requests | Dean & Barroso — *The Tail at Scale* | CACM 56(2) | 2013 | N/A (tạp chí) | 2316 | BigTable benchmark: hedge sau 10ms giảm p99.9 từ 1.800ms → 74ms với 2% request thêm; tied request giảm p99.9 ~38% | Rất tốt ở fan-out lớn | Trung bình | Có (Google) | 19/18/13/6/4/5/3 = **68** | C — với GitHub API mỗi hedge tiêu thêm rate-limit budget; ta chỉ có 1 upstream |
| M3.4 Circuit breaker đầy đủ (Closed/Open/Half-Open) | Azure Architecture Center — Circuit Breaker pattern; Nygard *Release It!* (Chưa xác minh được) | Vendor docs | 2026 (bản cập nhật) | N/A | N/A | Không có số đo | Fail-fast khi Open | Trung bình–cao (state phải nằm ở Redis trên serverless) | Có | 10/5/14/9/8/5/3 = **54** | C — Azure doc nêu: không phù hợp khi "well-known retry algorithms are sufficient" |
| M3.5 Retry budget (local token bucket) | Amazon Builders' Library (AWS SDK thêm từ 2016) | Engineering blog | 2019 | N/A | N/A | Không có số đo | N/A | Trung bình (state per-instance) | Có | 11/6/13/8/9/6/4 = **57** | C |

Bối cảnh bổ sung (không chấm điểm, không phải method): Bronson et al., *Metastable Failures in Distributed Systems*, HotOS '21 (CORE A, 80 citations) — nội dung chi tiết Chưa xác minh được trong phiên này, chỉ xác minh metadata.

### P4 — Rate limiting API của mình

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M4.1 Sliding window counter** (`@upstash/ratelimit` `slidingWindow`) + ephemeral cache + fail-open timeout | Cloudflare — *How we built rate limiting capable of scaling to millions of domains* (2017-06-07); Upstash ratelimit docs | Engineering blog; vendor docs | 2017 | N/A | N/A | 400 triệu request từ 270.000 nguồn: 0,003% request bị cho qua/chặn sai; sai lệch trung bình 6%; 1 INCR + 1 GET mỗi request (bản Cloudflare) | Thêm 1 round trip Redis; identifier đã bị chặn được từ chối in-memory | Rất thấp (thư viện có sẵn) | Có | 11/15/15/12/15/10/5 = **83** | **A** |
| M4.2 Token bucket | Tarjan — *Scaling your API with rate limiters* (Stripe, 2017-03-30); Upstash docs | Engineering blog | 2017 | N/A | N/A | Không có số đo | Upstash: "expensive in computation" | Thấp | Có (Stripe + Redis) | 11/7/15/11/14/9/5 = **72** | B |
| M4.3 Fixed window | Upstash docs | Vendor docs | N/A | N/A | N/A | Không có số đo | Rẻ nhất | Rất thấp | Có; burst ở biên window | 7/5/14/9/15/10/5 = **65** | C |
| M4.4 GCRA | ITU-T I.371 (Chưa xác minh được — không truy cập được nguồn gốc); leaky bucket: Turner, IEEE Communications Magazine 1986 (19 citations theo S2) | Chuẩn ITU / tạp chí | 1986 | N/A | 19 | Chưa xác minh được | Chưa xác minh được | Cao (Lua script tự viết, `@upstash/ratelimit` không có) | Chưa xác minh được | 10/4/10/11/7/4/3 = **49** | C |
| M4.5 Distributed Rate Limiting (gossip, global token bucket) | Raghavan et al. — *Cloud Control with Distributed Rate Limiting* | SIGCOMM '07 | 2007 | A* | 257 | Số liệu trong paper: Chưa xác minh được (chỉ xác minh metadata) | N/A | Rất cao | Không phù hợp serverless 1 Redis | 19/16/6/8/3/2/2 = **56** | C |

Từ Stripe (đã xác minh): rate limiter phải **fail open** khi Redis lỗi, có kill switch, dark-launch trước khi enforce.

### P5 — Time Machine

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Latency | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **M5.1 `createdAt`/`pushedAt`/`isArchived` (có sẵn trong payload M1.1) + `GET /repos/{o}/{r}/stargazers/history` lazy cho top‑N repo** | GitHub REST docs (activity/starring); Cuilty & Iyer — GitHub Blog 2026-10-14 | Vendor docs + engineering blog | 2026 | N/A | N/A | `react/react` (~251.000 star): ~2.511 request (endpoint cũ) → ~24 request (endpoint mới); mỗi request tối đa 30 tuần daily count | Chi phí tỉ lệ tuổi repo, không tỉ lệ số star | Thấp | Có nhưng mới (2026); quyền/auth cần thiết: Chưa xác minh được | 12/14/13/15/14/9/4 = **81** | **A** |
| M5.2 List stargazers + `application/vnd.github.star+json` (`starred_at`) | GitHub REST docs; Borges & Valente, JSS 2018 (379 citations) nghiên cứu star growth — cách thu thập: Chưa xác minh được (abstract không nêu) | Vendor docs; JSS | 2018 | N/A | 379 | N/A | 100 stargazer/request | Trung bình | **Không** — docs: từ 07/2026 chỉ admin + collaborator; trần 40.000 star (400 trang) chỉ có nguồn bên thứ ba (star-history.com), GitHub docs: Chưa xác minh được | 12/8/5/3/2/5/2 = **37** | C |
| M5.3 GH Archive + BigQuery (`WatchEvent`, `ForkEvent`) | gharchive.org; GitHub event types docs; Gousios — *The GHTorrent dataset and tool suite* (MSR 2013, CORE A, 620 citations) là tiền lệ học thuật về mirror event | Dataset công khai | 2011– | N/A | N/A | Không có số đo | Batch, không realtime | Cao (GCP project, job định kỳ, lưu kết quả) | Có; dữ liệu từ 2011-02-12, cập nhật hàng giờ, 1TB query free/tháng | 14/8/12/8/5/3/2 = **52** | C |
| M5.4 Tự snapshot định kỳ (cron → Redis) | Không có nguồn học thuật | N/A | N/A | N/A | N/A | N/A | N/A | Trung bình | Chỉ có lịch sử từ ngày bắt đầu snapshot; 250MB Redis | 5/3/10/6/8/6/3 = **41** | C |
| M5.5 Mô phỏng thuần (nội suy star từ `createdAt` → hiện tại) | Không có nguồn | N/A | N/A | N/A | N/A | N/A | 0 call | Rất thấp | Dữ liệu giả → phải gắn nhãn "simulated" | 4/2/8/12/15/10/5 = **56** | C (chỉ dùng làm fallback có nhãn) |

Phân loại dữ liệu Time Machine:

| Dữ liệu | Lấy được thật? | Nguồn |
|---|---|---|
| Ngày hành tinh sinh ra (`createdAt`), lần push cuối, archived | Có, 0 call thêm | GraphQL `Repository` (đã xác minh field) |
| Star theo tuần/ngày | Có | `/stargazers/history` (≤30 tuần/trang, ≤100 trang) |
| Danh tính + thời điểm từng star | Không (trừ repo mình là admin/collaborator) | Bị hạn chế từ 07/2026 |
| Contribution theo ngày | Có | GraphQL `contributionsCollection(from,to).contributionCalendar.weeks.contributionDays{date,contributionCount}`; giới hạn span 1 năm/lần gọi: Chưa xác minh được |
| Fork theo thời gian | Chưa xác minh được (endpoint list forks và giới hạn của nó chưa được kiểm tra) → mặc định: mô phỏng có nhãn, hoặc GH Archive `ForkEvent` (Phase 4) |
| Unstar trong quá khứ | Không — phải snapshot hoặc GH Archive | — |

## 3. Verification log

| Hạng mục | Kiểm ở đâu | Kết quả |
|---|---|---|
| REST rate limits, secondary limits, headers | docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api | OK |
| GraphQL point formula, node limit, timeout 10s | docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api | OK |
| Conditional request, 304 không tính limit, gọi tuần tự | docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api | OK |
| Pagination (`link` header, `per_page` max 100) | docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api | OK |
| GraphQL field `Repository.*`, `User.repositories` args, `ContributionCalendar*` | docs.github.com/en/graphql/reference/repos, /users | OK. `StargazerEdge.starredAt`: **Chưa xác minh được** (trang bị cắt). `RepositoryOrderField` (ví dụ `STARGAZERS`): **Chưa xác minh được**. GraphQL có hỗ trợ ETag/304 hay không: **Chưa xác minh được** |
| Star history endpoint, hạn chế stargazers | docs.github.com/en/rest/activity/starring; blog.github.com (Cuilty & Iyer, 2026-10-14); star-history.com (2026-09-05) | OK. Yêu cầu auth của endpoint history: **Chưa xác minh được**. Trần 40.000: chỉ nguồn bên thứ ba |
| XFetch: tiêu đề, tác giả, venue, thuật toán, thí nghiệm | Đọc trực tiếp PDF vldb.org/pvldb/vol8/p886-vattani.pdf trang 886–893 | OK. Code repo chính thức: N/A (không thấy trong các trang đã đọc; trang 894+ chưa đọc) |
| Scaling Memcache: metadata + số 17K/s→1.3K/s | usenix.org trang presentation + PDF trang 388–389 | OK. DOI: N/A (USENIX không cấp trên trang) |
| Tail at Scale: tác giả, DOI, số hedged request | PDF barroso.org/publications/TheTailAtScale.pdf trang 74–78 (cacm.acm.org trả 403) | OK. Trang kết thúc bài: **Chưa xác minh được** |
| RFC 5861, RFC 9111 | rfc-editor.org | OK. DOI của RFC không hiện trên trang: **Chưa xác minh được**. Danh sách status heuristically cacheable (RFC 9110 §15.1): **Chưa xác minh được** (không fetch RFC 9110) |
| AWS jitter blog | aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter (curl, đọc text bài) + repo aws-samples/aws-arch-backoff-simulator (Apache-2.0) | OK. Công thức là ảnh nên không trích nguyên văn được |
| Builders' Library | builder.aws.com (redirect từ aws.amazon.com/builders-library) | OK |
| Cloudflare, Stripe, Upstash ratelimit (algorithms, features) | blog.cloudflare.com, stripe.com/blog/rate-limiters, upstash.com/docs | OK. Tác giả bài Cloudflare: **Chưa xác minh được**. Số Redis command mỗi lần check của Upstash: **Chưa xác minh được** |
| Vercel CDN cache, Runtime Cache, `after()`/`waitUntil`, Hobby limits | vercel.com/docs (cập nhật 11–12/2026) | OK. Vercel CDN có request collapsing khi MISS đồng thời hay không: **Chưa xác minh được** |
| Upstash free tier | upstash.com/pricing/redis | OK (250MB vs 256MB mâu thuẫn ngay trên trang) |
| Azure circuit breaker | learn.microsoft.com | OK |
| Citation counts | Semantic Scholar Graph API | OK cho 10 paper. *Six Million (Suspected) Fake Stars* (ICSE'26): 429 liên tục → **Chưa xác minh được**; paper này có dùng GH Archive hay không cũng **Chưa xác minh được** → không dùng làm bằng chứng |
| CORE rank | portal.core.edu.au (CORE2023) | VLDB A*, SIGCOMM A*, ICSE A*, MSR A, SANER A, ICSA A, ICSME A, HotOS A, USENIX ATC A. NSDI hiển thị "National: USA" (không phải A*/A/B/C). Tạp chí (CACM, JSS, IEEE Comm. Mag.) không thuộc bảng conference → N/A |
| Google Scholar | Không truy vấn | **Chưa xác minh được** cho mọi paper |
| GCRA / ITU-T I.371; Nygard *Release It!*; Hystrix | Không fetch được nguồn gốc | **Chưa xác minh được** |

## 4. Recommended methods + repo mapping

Thứ tự theo tầng request: CDN → rate limit → Redis → GitHub.

```
Browser ──> Vercel CDN (M2.1: s-maxage/SWR/SIE, 404 negative)
              │ MISS/STALE
              v
        Route Handler ──> enforceRateLimit (M4.1)
              │
              v
        getOrRevalidate (M2.2 XFetch + M2.3 lock khi cold + M3.1 stale fallback)
              │ recompute
              v
        githubFetch (M3.2 timeout/backoff/jitter, gate theo x-ratelimit-reset)
              │
              v
        GitHub GraphQL (M1.1) / REST star history (M5.1)
```

### R1 — M2.1 CDN cache với SWR + stale-if-error (87, A) — Phase 1

- **Problem:** mỗi lượt xem galaxy chạy function + Redis + (có thể) GitHub; quota Hobby/Upstash hữu hạn.
- **Evidence:** RFC 5861 định nghĩa hai directive; Vercel docs xác nhận hỗ trợ cả hai, cache được 404, HIT không cần chạy function.
- **Vị trí:** `apps/web/app/api/galaxy/[username]/route.ts: GET()`, tương tự cho `repos`, `planet/[owner]/[repo]`, `timeline/[username]`, `og/[username]`; helper `apps/web/app/api/_lib/cache-headers.ts: cacheControl(kind)`.
- **Các bước:**
  1. Trả `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800` cho 200 (giá trị TTL là Estimated, cần tinh chỉnh bằng benchmark).
  2. 404 user không tồn tại: `s-maxage=300` (negative cache ngắn để user mới tạo không bị kẹt).
  3. Lỗi 5xx/429 từ GitHub mà không có stale: `Cache-Control: no-store` (không cache lỗi).
  4. Chuẩn hoá `username` về lowercase (redirect 308) để không phân mảnh cache key. Giả định username GitHub không phân biệt hoa thường — chưa kiểm chứng trong phiên này.
  5. Không đọc cookie / không set `Set-Cookie` / không `Vary: Cookie` ở các route này (điều kiện cacheable của Vercel).
- **Expected benefit:** phần lớn request lặp lại không chạm function/Redis/GitHub — *Estimated impact*; KPI "<1s cached galaxy load" phụ thuộc chủ yếu vào tầng này.
- **Risks/trade-offs:** dữ liệu cũ tối đa `s-maxage + SWR`; cache theo region và best-effort nên traffic thưa vẫn MISS; CDN HIT bỏ qua rate limiter (chấp nhận được vì không tốn tài nguyên origin). Cost: $0. Maintenance: gần như 0.

### R2 — M1.1 GraphQL một query mỗi trang (86, A) — Phase 1

- **Problem:** REST cần 1 call user + ⌈N/100⌉ call repos + N call `/languages`.
- **Evidence:** SANER 2019 (94%/99% giảm kích thước, median); GitHub docs: cost = số request connection / 100.
- **Vị trí:** `packages/github-sdk/repositories.ts: fetchUserGalaxy(username, {maxRepos})`, `paginateRepositories(login, cursor)`; `packages/github-sdk/contributions.ts: fetchContributionCalendar(login, from, to)`; query string đặt cạnh trong `packages/github-sdk/queries.ts`; validate bằng `packages/galaxy-schema`.
- **Các bước:**
  1. Query: `user(login){ followers{totalCount} repositories(first:100, after:$cursor, ownerAffiliations:[OWNER], privacy:PUBLIC, orderBy:…){ totalCount pageInfo{hasNextPage endCursor} nodes{ name stargazerCount forkCount isArchived isFork createdAt pushedAt primaryLanguage{name color} languages(first:5){ totalSize edges{ size node{name} } } } } }`.
  2. Ước lượng cost theo công thức docs: 1 (user) + 1 (repositories) + 100 (languages) = 102 → ~1 point/trang; user 1.000 repo ≈ 10 point — *Estimated impact*, phải đo bằng header `x-ratelimit-used`.
  3. Phân trang **tuần tự** (khuyến nghị của GitHub), dừng ở `maxRepos` (mặc định 1.000, khớp KPI 1000+ planets); phần còn lại lazy qua `/api/galaxy/:username/repos?cursor=`.
  4. Trang đầu trả ngay cho client (galaxy render 100 hành tinh sáng nhất), các trang sau nạp dần bằng TanStack Query `useInfiniteQuery`.
  5. Token: 1 fine-grained PAT read-only public, chỉ ở env server (`GITHUB_TOKEN`), không có prefix `NEXT_PUBLIC_`, không log, không trả trong response.
- **Expected benefit:** ~10 round trip thay vì ~1.000+ cho user 1.000 repo — *Estimated impact* (suy ra từ cấu trúc API, không phải benchmark).
- **Risks:** query nặng có thể chạm timeout 10s và bị trừ thêm point → giữ `languages(first:5)`, giảm `first` xuống 50 nếu timeout; 1 PAT = 5.000 point/h dùng chung cho mọi visitor (R1+R3 giảm áp lực). Cost $0.

### R3 — M2.2 XFetch + M2.3 lock khi cold miss + M3.1 stale fallback trong `getOrRevalidate()` (86 / 81 / 83, A) — Phase 1 (XFetch + stale), Phase 2 (lock)

- **Problem:** key hot hết hạn → nhiều function instance cùng gọi GitHub (stampede) → cháy rate limit; GitHub lỗi → trang trắng.
- **Evidence:** VLDB 2015 (không stampede >8 trên trace Goodreads, β=1, không cần tuning theo request rate); NSDI 2013 (17K/s → 1.3K/s; stale value chấp nhận được với đa số ứng dụng); RFC 5861.
- **Vị trí:** `packages/github-sdk/cache.ts`:
  - `getOrRevalidate<T>(key, loader, {softTtl, hardTtl, beta = 1}): Promise<{value: T, stale: boolean}>`
  - `shouldRefreshEarly(now, expiry, delta, beta, rand = Math.random)` — hàm thuần, dễ test
  - `withLock(key, ttlSec, fn)` — `SET lock:{key} 1 NX EX 15`
- **Các bước:**
  1. Lưu `{value, delta, softExpiry}` trong 1 key Redis, TTL vật lý = `hardTtl` (ví dụ soft 1h, hard 7d — Estimated).
  2. Đọc 1 `GET`. Nếu có value và `now − delta·β·ln(rand()) < softExpiry` → trả value (fresh).
  3. Nếu có value nhưng điều kiện XFetch kích hoạt hoặc đã quá `softExpiry` → **trả value cũ ngay** và refresh trong `after()` của `next/server` (Next.js ≥15.1, Vercel docs) — kết hợp XFetch với SWR phía origin.
  4. Không có value (cold): `withLock`; instance thua lock đợi ngắn (ví dụ 3 lần × 300ms) đọc lại cache, hết thì tự load (fail-open).
  5. `loader` ném lỗi/timeout mà còn value cũ → trả `{stale: true}`, route thêm header `X-GitGalaxy-Stale: 1` và UI hiện badge "dữ liệu cũ".
  6. Negative entry: lưu `{notFound: true}` TTL 10 phút.
  7. Đo `delta` = thời gian `loader` thực tế, ghi lại mỗi lần recompute (đúng Figure 3 của paper).
- **Expected benefit:** số recompute đồng thời mỗi lần hết hạn về ~1–2 (theo paper, trong điều kiện trace của họ); với traffic GitGalaxy là *Estimated impact*.
- **Risks/trade-offs:** XFetch refresh sớm hơn TTL một chút (thêm vài call GitHub); lock thêm 1–2 command/cold miss và độ phức tạp → chỉ bật khi benchmark cho thấy cold stampede thật; payload galaxy lớn so với 250MB Redis → lưu schema gọn, không lưu raw GraphQL. Cost: mỗi origin request ≈ 1 GET (+1 SET khi refresh) trong quota 500K/tháng.

### R4 — M3.2 Timeout + backoff full jitter + gate theo rate-limit reset (80, A) — Phase 1

- **Problem:** GitHub chậm/lỗi tạm thời; retry sai cách làm cạn budget hoặc bị ban.
- **Evidence:** AWS (jitter giảm hơn nửa số call ở 100 client; retry chồng tầng nhân tải); GitHub docs (chờ `retry-after` / `x-ratelimit-reset`, không có thì ≥1 phút).
- **Vị trí:** `packages/github-sdk/client.ts: githubFetch(request, {timeoutMs, maxRetries = 2})`, `backoffDelay(attempt, base, cap, rand)`, `readRateLimit(headers)`.
- **Các bước:**
  1. `AbortSignal.timeout(timeoutMs)`; khởi điểm 8s (dưới timeout 10s của GitHub — Estimated), sau đó đặt theo p99.9 đo được.
  2. Chỉ retry lỗi mạng/5xx; `sleep = random(0, min(cap, base·2^attempt))`; retry ở **một tầng duy nhất** (tắt retry mặc định của Octokit/TanStack Query phía server cho call này).
  3. 403/429: không retry trong request; ghi `gh:blocked_until = retry-after | x-ratelimit-reset` vào Redis (1 SET có EX). Mọi instance kiểm tra key này trước khi gọi GitHub → nếu còn hạn thì đi thẳng nhánh stale (R3). Đây là dạng circuit breaker tối giản điều khiển bằng tín hiệu của chính GitHub, không cần state machine.
  4. Khi `x-ratelimit-remaining` thấp (ví dụ <10%): chỉ phục vụ stale cho key đã có, ưu tiên budget cho galaxy chưa từng cache.
- **Expected benefit:** giới hạn tail latency ở `timeout × (1 + retries)`; không vi phạm chính sách GitHub — *Estimated impact*.
- **Risks:** timeout quá ngắn làm tăng lỗi giả; thêm 1 GET Redis để đọc gate (có thể gộp bằng `MGET` với key cache). Cost $0.

### R5 — M4.1 Sliding window rate limit (83, A) — Phase 1

- **Problem:** bot quét `/api/galaxy/*` với username ngẫu nhiên → mọi request là MISS → đốt budget GitHub + Redis.
- **Evidence:** Cloudflare (0,003% sai trên 400M request); Stripe (fail open, dark launch); Upstash (ephemeral cache chặn in-memory, timeout → cho qua).
- **Vị trí:** `apps/web/app/api/_lib/rate-limit.ts: enforceRateLimit(request, bucket)`; gọi ở đầu mỗi Route Handler có khả năng MISS.
- **Các bước:**
  1. `new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(30, '60 s'), ephemeralCache: new Map(), timeout: 1000 })` khai báo ngoài handler (ngưỡng là Estimated).
  2. Identifier = IP (`ipAddress(request)` của `@vercel/functions`); bucket riêng, chặt hơn cho route đắt (`/api/compare`, `/api/timeline`).
  3. Vượt ngưỡng → 429 + `Retry-After`, `Cache-Control: no-store`.
  4. Chạy chế độ chỉ log 1 tuần trước khi enforce (dark launch).
  5. Chỉ kiểm tra rate limit khi cache Redis MISS nếu cần tiết kiệm command (đọc cache trước, limit sau) — đánh đổi: bot đọc key đã cache không bị giới hạn, vô hại.
- **Expected benefit:** chặn trên số call GitHub mà 1 IP gây ra/phút — *Estimated impact*.
- **Risks:** IP dùng chung (NAT, trường học) bị chặn nhầm; mỗi check tốn command Upstash (số lượng: Chưa xác minh được) → đo thực tế. Cost: nằm trong 500K command/tháng nếu R1 hoạt động.

### R6 — M5.1 Time Machine hai tầng (81, A) — Phase 2

- **Problem:** GitHub không có "trạng thái tại thời điểm T"; danh sách stargazer đã bị khoá.
- **Evidence:** GitHub docs + GitHub Blog (2.511 → 24 request cho ~251k star).
- **Vị trí:** `packages/github-sdk/repositories.ts: fetchStarHistory(owner, repo, {maxPages})`; `apps/web/app/api/timeline/[username]/route.ts`; hàm thuần `packages/galaxy-engine/generators/timeline.ts: buildTimeline(repos, starHistories)`.
- **Các bước:**
  1. Tầng 1 (0 call thêm): hành tinh xuất hiện tại `createdAt`, "chết" khi `isArchived`; kích thước tại T nội suy tuyến tính từ 0 → `stargazerCount` và **gắn nhãn `simulated: true`**.
  2. Tầng 2 (lazy): với top‑N repo theo star (N=10, Estimated), gọi `/stargazers/history` tuần tự, cộng dồn `total` từng tuần → đường cong thật, `simulated: false`. Dừng sớm khi tới tuần `createdAt`.
  3. Cache star history với soft TTL dài (24h) vì quá khứ không đổi; chỉ trang 1 (30 tuần gần nhất) cần refresh.
  4. Áp dụng công thức `R = Rmin + k·log10(1+stars_T)` phía client từ chuỗi đã cộng dồn.
  5. Fork/moon theo thời gian: mô phỏng có nhãn cho đến khi kiểm chứng được nguồn dữ liệu (xem mục chưa xác minh).
- **Expected benefit:** timeline thật cho các hành tinh lớn với chi phí ~⌈tuổi repo (tuần)/30⌉ request/repo — suy ra từ docs; ví dụ repo 10 năm ≈ 18 request (*Estimated impact*).
- **Risks:** endpoint mới (2026), có thể đổi; trả 422 khi "validation failed or spammed"; "week and day boundaries are not guaranteed to align with UTC"; unstar lịch sử không phản ánh. Cost $0.

### Không đề xuất (và lý do)

- Hedged requests (68, C): bằng chứng rất mạnh nhưng dành cho fan-out nhiều replica; ở đây làm tăng tiêu thụ rate limit.
- Circuit breaker đầy đủ (54, C): R4 bước 3 đủ dùng; state machine phân tán trên serverless là over-engineering cho solo dev.
- Queue/worker, Postgres, GH Archive pipeline (52, C): vi phạm ràng buộc $0 + đơn giản; để Phase 4.
- Octokit throttling plugin (61, C): hữu ích cho script chạy 1 process, không chia sẻ state giữa instance nếu không thêm Bottleneck + Redis.

### Phase

| Phase | Nội dung |
|---|---|
| 1 — Quick wins | R1, R2, R3 (XFetch + stale, chưa lock), R4, R5 |
| 2 — Architecture | R3 lock cold miss (nếu benchmark cho thấy cần), R6 |
| 3 — Advanced | M1.2 ETag/304 cho `/api/planet/:owner/:repo` và trang 1 star history; token bucket nếu cần burst; cân nhắc Runtime Cache thay Upstash |
| 4 — Experimental | GH Archive/BigQuery cho fork/unstar history; GitHub App/OAuth token theo visitor |

## 5. Benchmark plan

Công cụ: Vitest (unit + mô phỏng với fake timer và `rand` inject), một script load test HTTP (k6 hoặc autocannon) chạy vào preview deployment, mock GitHub bằng server giả có độ trễ + rate limit cấu hình được (không bắn tải vào GitHub thật).

| Variant | Cấu hình |
|---|---|
| Baseline | REST (user + repos + languages từng repo), không cache, không retry policy |
| A | GraphQL (R2), không cache |
| B | A + Redis TTL thường (không XFetch, không stale) |
| C | B + XFetch + stale fallback (R3) |
| D | C + CDN headers (R1) |
| E | D + lock cold miss (M2.3) |

| Metric | Cách đo |
|---|---|
| Latency p50/p95/p99 của `/api/galaxy/:username` (cold, warm-Redis, CDN HIT) | Load test; tách theo header `x-vercel-cache` |
| GitHub API calls / points mỗi galaxy | Đếm ở mock server; trên thật đọc `x-ratelimit-used` trước/sau |
| Stampede size (số recompute đồng thời khi 1 key hết hạn) | Mock: N client đồng thời, key hết hạn giữa chừng; so B vs C vs E — lặp lại thí nghiệm kiểu Figure 4–5 của paper XFetch |
| Cache hit ratio (CDN, Redis) | `x-vercel-cache`; counter trong `getOrRevalidate` |
| Tỉ lệ lỗi và tỉ lệ stale khi GitHub lỗi 100% trong 5 phút | Mock trả 500/429; kỳ vọng D trả 200 stale |
| Sai số rate limiter | Bắn đúng ngưỡng ±10%, đếm cho qua/chặn sai |
| Redis commands / request, cost / request | Upstash console; so với 500K/tháng |
| Time Machine: request / repo, thời gian dựng timeline | Đếm call `/stargazers/history` theo tuổi repo |

Tập test: user 10 / 100 / 1.000 / 3.000+ repo; user không tồn tại; tải 1, 10, 100 concurrent trên cùng username và trên username ngẫu nhiên.

Tiêu chí chấp nhận (mục tiêu, không phải kết quả): CDN HIT p95 <1s; ≤~10 GitHub point cho galaxy 1.000 repo; stampede size ≤2 ở variant C; 0 lỗi 5xx tới người dùng khi GitHub down mà đã có cache.

Self-check tối thiểu kèm code: unit test cho `shouldRefreshEarly()` (rand=1 → không refresh trước expiry; rand→0 → refresh; sau expiry luôn refresh) và `backoffDelay()` (không vượt `cap`).

## 6. References

| # | Title | Authors | Year | Venue | CORE | Citations (S2, 2026-12-22) | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Optimal Probabilistic Cache Stampede Prevention | Andrea Vattani, Flavio Chierichetti, Keegan Lowenstein | 2015 | PVLDB 8(8), tr. 886– (VLDB 2015) | A* (VLDB) | 4 | 10.14778/2757807.2757813 | https://www.vldb.org/pvldb/vol8/p886-vattani.pdf | N/A | Trace 1 tuần goodreads.com + burst tổng hợp | XFetch: early expiration phân phối mũ, chứng minh tối ưu, β=1 mặc định |
| 2 | Scaling Memcache at Facebook | Nishtala, Fugal, Grimm, Kwiatkowski, Lee, Li, McElroy, Paleczny, Peek, Saab, Stafford, Tung, Venkataramani | 2013 | NSDI '13, tr. 385–398 | "National: USA" (CORE2023) | 1003 | N/A | https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala | Chưa xác minh được | Production Facebook: 17K/s → 1.3K/s peak DB query | Lease chống stale set + thundering herd; stale values |
| 3 | The Tail at Scale | Jeffrey Dean, Luiz André Barroso | 2013 | CACM 56(2), tr. 74– (trang cuối: Chưa xác minh được) | N/A | 2316 | 10.1145/2408776.2408794 | https://www.barroso.org/publications/TheTailAtScale.pdf | N/A | BigTable: p99.9 1.800ms → 74ms với 2% request thêm | Hedged/tied requests, tail-tolerance |
| 4 | Migrating to GraphQL: A Practical Assessment | Gleison Brito, Thais Mombach, Marco Tulio Valente | 2019 | SANER 2019 | A | 63 | 10.1109/SANER.2019.8667986 | https://arxiv.org/abs/1906.07535 | Chưa xác minh được | 7 hệ thống: −94% field, −99% byte (median) | Lượng hoá lợi ích GraphQL so với REST |
| 5 | REST vs GraphQL: A Controlled Experiment | Gleison Brito, Marco Tulio Valente | 2020 | ICSA 2020 | A | 62 | 10.1109/ICSA47634.2020.00016 | arXiv 2003.04761 | Chưa xác minh được | Chưa xác minh được (chỉ kiểm metadata) | So sánh công sức viết query |
| 6 | What's in a GitHub Star? Understanding Repository Starring Practices in a Social Coding Platform | Hudson Borges, Marco Tulio Valente | 2018 | Journal of Systems and Software | N/A | 379 | 10.1016/j.jss.2018.09.016 | https://arxiv.org/abs/1811.07643 | Chưa xác minh được | Khảo sát 791 dev; 5.000 repo nhiều star nhất; 4 mẫu tăng trưởng | Star growth pattern (tham khảo cho mô phỏng) |
| 7 | Understanding the Factors That Impact the Popularity of GitHub Repositories | Hudson Borges, Andre Hora, Marco Tulio Valente | 2016 | ICSME 2016 | A | 369 | 10.1109/ICSME.2016.31 | arXiv 1606.04984 | Chưa xác minh được | Chưa xác minh được | Bối cảnh; không dùng làm bằng chứng chính |
| 8 | The GHTorrent Dataset and Tool Suite | Georgios Gousios | 2013 | MSR 2013 | A | 620 | 10.1109/MSR.2013.6624034 | Chưa xác minh được | Chưa xác minh được | Chưa xác minh được | Tiền lệ mirror event GitHub |
| 9 | Cloud Control with Distributed Rate Limiting | Raghavan, Vishwanath, Ramabhadran, Yocum, Snoeren | 2007 | SIGCOMM '07 | A* | 257 | 10.1145/1282380.1282419 | Chưa xác minh được | Chưa xác minh được | Chưa xác minh được | Rate limit phân tán (không áp dụng) |
| 10 | Metastable Failures in Distributed Systems | Bronson, Aghayev, Charapko, Zhu | 2021 | HotOS '21 | A | 80 | 10.1145/3458336.3465286 | Chưa xác minh được | N/A | Chưa xác minh được | Bối cảnh retry storm |
| 11 | New Directions in Communications (or Which Way to the Information Age?) | J. Turner | 1986 | IEEE Communications Magazine | N/A | 19 | 10.1109/MCOM.1986.1092946 | Chưa xác minh được | N/A | N/A | Leaky bucket (nguồn gốc) |
| 12 | RFC 5861 — HTTP Cache-Control Extensions for Stale Content | Mark Nottingham | 2010 | RFC (Informational, Independent Submission) | N/A | N/A | Chưa xác minh được | https://www.rfc-editor.org/rfc/rfc5861.html | N/A | N/A | `stale-while-revalidate`, `stale-if-error` |
| 13 | RFC 9111 — HTTP Caching | R. Fielding, M. Nottingham, J. Reschke (eds.) | 2022 | IETF Standards Track, STD 98 | N/A | N/A | Chưa xác minh được | https://www.rfc-editor.org/rfc/rfc9111.html | N/A | N/A | Validation/304, `s-maxage`, stale serving, negative caching |
| 14 | Exponential Backoff and Jitter | Marc Brooker | 2015 | AWS Architecture Blog | N/A | N/A | N/A | https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ | https://github.com/aws-samples/aws-arch-backoff-simulator | Mô phỏng OCC: call giảm hơn một nửa ở 100 client | Full/Equal/Decorrelated jitter |
| 15 | Timeouts, retries, and backoff with jitter | Marc Brooker | 2019 | Amazon Builders' Library | N/A | N/A | N/A | https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter | N/A | N/A | Chọn timeout theo percentile, retry 1 tầng, token bucket retry |
| 16 | How we built rate limiting capable of scaling to millions of domains | Chưa xác minh được (Cloudflare) | 2017 | Cloudflare Blog | N/A | N/A | N/A | https://blog.cloudflare.com/counting-things-a-lot-of-different-things/ | N/A | 400M request / 270.000 nguồn: 0,003% sai | Sliding window counter xấp xỉ |
| 17 | Scaling your API with rate limiters | Paul Tarjan | 2017 | Stripe Engineering Blog | N/A | N/A | N/A | https://stripe.com/blog/rate-limiters | https://gist.github.com/ptarjan/e38f45f2dfe601419ca3af937fff574d | N/A | Token bucket trên Redis, fail open, dark launch |
| 18 | From 2,500 requests to 24: rebuilding star history without the stargazers | Taylor Cuilty, Sarita Iyer | 2026 | GitHub Blog (Engineering) | N/A | N/A | N/A | https://github.blog/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/ | N/A | ~2.511 → ~24 request (react/react) | Star history endpoint |
| 19 | GitHub Docs: REST rate limits; GraphQL rate & query limits; REST best practices; pagination; starring; GraphQL reference (repos, users); event types | GitHub | 2026 (truy cập) | Official docs | N/A | N/A | N/A | https://docs.github.com | N/A | N/A | Toàn bộ ràng buộc ở mục 1 |
| 20 | Vercel Docs: CDN Cache; Runtime Cache; `@vercel/functions`; Hobby plan | Vercel | 2026 | Official docs | N/A | N/A | N/A | https://vercel.com/docs/caching/cdn-cache | N/A | N/A | Điều kiện cacheable, SWR/SIE, `after()` |
| 21 | Upstash Docs: Ratelimit algorithms & features; Redis pricing | Upstash | 2026 (truy cập) | Official docs | N/A | N/A | N/A | https://upstash.com/docs/redis/sdks/ratelimit-ts/algorithms | Chưa xác minh được | N/A | Sliding window, ephemeral cache, timeout fail-open, quota free |
| 22 | Circuit Breaker pattern | Microsoft (Azure Architecture Center) | 2026 (bản cập nhật) | Official docs | N/A | N/A | N/A | https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker | N/A | N/A | 3 trạng thái; khi nào không nên dùng |
| 23 | GH Archive | gharchive.org | 2011– | Dataset công khai | N/A | N/A | N/A | https://www.gharchive.org/ | Chưa xác minh được | N/A | Public timeline từ 2011-02-12, BigQuery, cập nhật hàng giờ |
| 24 | octokit/plugin-throttling.js | Octokit | N/A | README (MIT) | N/A | N/A | N/A | https://github.com/octokit/plugin-throttling.js | (chính nó) | N/A | Throttle theo best practice; cluster cần Redis |
| 25 | The New GitHub Star History API | star-history.com | 2026 | Blog bên thứ ba (chỉ dùng cho con số 40.000) | N/A | N/A | N/A | https://www.star-history.com/blog/new-github-star-history-api | N/A | N/A | Trần 400 trang / 40.000 star của endpoint cũ |
