# GitGalaxy — Research Report & Implementation Plan

Ngày: 2026-12-22 · Trạng thái: research và xác minh chéo đã xong; chưa có dòng code nào, mọi con số hiệu năng cho GitGalaxy là ước lượng.

Báo cáo này tổng hợp sáu báo cáo chi tiết. Bảng so sánh đầy đủ mọi candidate, verification log và reference record (authors, DOI, citation, CORE) nằm trong từng file:

| File | Phạm vi |
|---|---|
| [01-github-data-layer.md](01-github-data-layer.md) | GitHub API, cache, resilience, rate limit, Time Machine data |
| [02-rendering-performance.md](02-rendering-performance.md) | Instancing, WebGL2/WebGPU, depth, picking, adaptive quality |
| [03-procedural-generation.md](03-procedural-generation.md) | Hash/PRNG, noise, atmosphere, galaxy shape, visual mapping |
| [04-layout-visualization.md](04-layout-visualization.md) | Layout, graph layout, camera, hiệu quả của 3D, animation |
| [05-web-delivery.md](05-web-delivery.md) | Load time, nơi tính galaxy, state, OG image, a11y, RUM |
| [06-architecture-ops.md](06-architecture-ops.md) | Monolith/monorepo, boundary, schema, testing, serverless |
| [07-verification.md](07-verification.md) | Xác minh chéo độc lập |

Quy ước: **"Estimated impact"** = ước lượng cho GitGalaxy, không phải số đo. **"Chưa xác minh được"** = không kiểm chứng được từ nguồn gốc.

---

## 1. Repository Architecture Summary

**Repo hiện trống** — không có code, chưa `git init`. Không có request flow, database, cache hay bottleneck thực tế nào để đo. Mọi phân tích dưới đây dựa trên spec (stack, cấu trúc thư mục, API, KPI) và mọi "vị trí triển khai" là file **dự kiến**.

Kiến trúc theo spec: monorepo pnpm + Turborepo; Next.js App Router trên Vercel, Route Handlers là backend duy nhất; Three.js + React Three Fiber; Octokit; Upstash Redis; pipeline `username → cache → GitHub collector → normalize → procedural generation → render → share`.

Không có: message queue, search engine, vector DB, AI/ML, background job. Các mục research tương ứng trong yêu cầu (retrieval, ranking, RAG) không áp dụng.

## 2. Current Problems

Vì chưa có code, đây là rủi ro thiết kế trong spec, không phải bug đã quan sát.

| # | Problem | Nguồn gốc trong spec |
|---|---|---|
| P1 | Một PAT 5.000 point/giờ dùng chung cho mọi visitor; REST cần ~1.000+ call cho user 1.000 repo | Mục 5, 11 |
| P2 | Cache stampede khi key hot hết hạn; GitHub lỗi → trang trắng | Mục 5 |
| P3 | Bot quét username ngẫu nhiên đốt quota GitHub và Redis | Mục 11 |
| P4 | 1.000+ `<mesh>` = 1.000+ draw call, vượt ngân sách R3F | KPI mục 13 |
| P5 | "Cùng repo luôn cùng hình dạng" không đạt được với hash `sin` trong GLSL | Mục 6 |
| P6 | Layout phải không chồng lấn, tất định, và không nhảy khi tua Time Machine | Mục 3, 11 |
| P7 | Bundle 3D chặn hydration; KPI "<1s" không nói đo cái gì | Mục 13 |
| P8 | `galaxy-engine/{shaders,renderers}` kéo Three.js vào package định tái sử dụng cho CLI/Action | Mục 7, 12 |
| P9 | Time Machine: GitHub không có trạng thái lịch sử | Mục 11 |
| P10 | Canvas không có nội dung cho screen reader, không có fallback khi WebGL hỏng | Mục 11 |
| P11 | Cấu trúc thừa cho MVP một người: `packages/ui`, `docker-compose.yml`, Postgres, Turborepo | Mục 4, 7 |

## 3. Research Questions

1. Lấy dữ liệu một user với ít request nhất và sống sót qua rate limit bằng cách nào?
2. Cache nhiều tầng nào chống stampede và phục vụ stale khi GitHub lỗi, trong free tier?
3. Kỹ thuật nào giữ 60 FPS với 1.000+ hành tinh trên WebGL; WebGPU có đáng không?
4. Hash nào cho kết quả bit-exact giữa TypeScript và GLSL trên mọi GPU?
5. Layout nào tất định, không chồng lấn và ổn định theo thời gian?
6. 3D có thực sự hiệu quả cho người dùng; cần bù bằng gì?
7. Tải trang thế nào để LCP không phụ thuộc chunk 3D?
8. Ranh giới package nào để engine tái sử dụng được?
9. Chiến lược test nào hợp với generator tất định và UI WebGL?

## 4. Search Methodology

- 6 agent độc lập, mỗi agent một nhóm problem; ≥3 candidate cho mỗi problem.
- Mỗi paper phải được kiểm từ trang nguồn: title, authors, year, venue, DOI, citation, code. Trường không kiểm được ghi "Chưa xác minh được".
- Chấm 0–100: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance improvement 15 · Compatibility 15 · Implementation complexity 10 · Maintenance cost 5. S 90–100, A 80–89, B 70–79, C <70. Chỉ đề xuất S/A.
- Điểm số là đánh giá của agent theo rubric, không phải phép đo.
- 1 agent thứ bảy xác minh chéo: claim tác động lớn, DOI qua Crossref, mâu thuẫn giữa các báo cáo.

## 5. Sources Used

- **Peer-reviewed:** PVLDB, NSDI, HotOS, ICSE, ASE, SANER, TSE, ICFP, InfoVis/TVCG, CHI, SIGGRAPH/TOG, JCGT, Journal of Graphics Tools, CGF.
- **Chuẩn:** RFC 5861, RFC 9111, WCAG 2.2, GLSL ES 3.00, CSS Color 4.
- **Docs chính thức:** docs.github.com, Vercel, Next.js, Upstash, three.js, R3F, drei, d3, MDN, web.dev.
- **Engineering:** AWS (backoff + jitter), Cloudflare và Stripe (rate limiting), GitHub Blog, DORA.
- **Giới hạn nguồn:** Google Scholar không truy cập được (citation lấy từ Semantic Scholar/Crossref); cổng CORE bị 403 với phần lớn agent; hai phép đo three.js là bài forum trên một máy desktop; không có phép đo mobile peer-reviewed nào.

## 6. Candidate Papers

Danh sách đầy đủ ở mục "Candidate methods" và "References" của từng file. Các nguồn làm nền cho đề xuất S/A:

| Nguồn | Venue, năm | Dùng cho |
|---|---|---|
| Vattani, Chierichetti, Lowenstein — Optimal Probabilistic Cache Stampede Prevention | PVLDB 2015 | XFetch |
| Brito, Mombach, Valente — Migrating to GraphQL: A Practical Assessment | SANER 2019 | GraphQL |
| RFC 5861 — HTTP Cache-Control Extensions for Stale Content | IETF 2010 | SWR, stale-if-error |
| Ghemawat et al. — Towards Modern Development of Cloud Applications | HotOS 2023 | Modular monolith |
| Gao, Bird, Barr — To Type or Not to Type | ICSE 2017 | TypeScript strict |
| Claessen, Hughes — QuickCheck | ICFP 2000 | Property-based testing |
| Romano et al. — flaky UI tests | ICSE 2021 | Không pixel-diff |
| Jarzynski, Olano — Hash Functions for GPU Rendering | JCGT 2020 | `pcg3d` |
| McEwan et al. — Efficient computational noise in GLSL | J. Graphics Tools 2012 | Simplex noise |
| van Wijk, Nuij — Smooth and Efficient Zooming and Panning | InfoVis 2003 | Camera fly-to |
| Robertson et al. — Effectiveness of Animation in Trend Visualization | TVCG 2008 | Time Machine |
| Wettel, Lanza, Robbes — Software Systems as Cities: A Controlled Experiment | ICSE 2011 | Metaphor 3D |
| Cockburn, McKenzie — 2D vs 3D spatial memory | CHI 2002 | 2.5D + fallback |
| Vogel — A better way to construct the sunflower head | Math. Biosciences 1979 | Layout |

## 7. Paper Verification

Một agent độc lập kiểm lại, chi tiết ở [07-verification.md](07-verification.md).

**Kết quả**

- **12 nhóm claim tác động lớn:** không claim nào sai so với nguồn gốc. Đã xác nhận: XFetch (PVLDB 2015), SANER 2019, HotOS '23, Gao ICSE '17, `pcg3d` (JCGT 2020), `stegu/webgl-noise`, van Wijk & Nuij và `d3.interpolateZoom`, Vercel hỗ trợ `s-maxage`/SWR/`stale-if-error`, `runtime = 'edge'` deprecated, GitHub khoá danh sách stargazer và có endpoint `stargazers/history`, `reversedDepthBuffer`, `frameloop="demand"`, `PerformanceMonitor`.
- **DOI:** kiểm toàn bộ 124 DOI qua Crossref, 0 DOI chết. 1 DOI sai (Clark 1976 trong file 02, đã sửa thành `10.1145/360349.360354`). 5 chỗ lệch năm giữa năm hội nghị và năm in (04 ref #5, #9, #14, #15; 06 ref #8) — chưa sửa trong file con.

**Lưu ý kèm theo**

- 304 từ GitHub chỉ không tính rate limit khi request có `Authorization` hợp lệ.
- Path `stargazers/history` chỉ có trong REST docs; bài blog GitHub không nêu.

**Chưa xác minh được**

- **CORE rank: toàn bộ.** Cổng CORE trả 403 cho agent xác minh và cho nhóm 04. Rank ghi trong các file 01, 02, 03, 05, 06 không tái lập được, và các file đó không thống nhất bộ dữ liệu (CORE2023 hay ICORE2026). Coi mọi CORE rank trong bộ tài liệu này là chưa kiểm chứng.
- **Citation count:** chỉ từ Semantic Scholar/Crossref, không kiểm lại; không có Google Scholar.
- **Wettel et al. +24% / −12%:** chỉ thấy trên trang dự án của tác giả, PDF trả 403.
- **Hai phép đo three.js trên forum** (10k instance; WebGPU so với WebGL): không kiểm lại nội dung.
- **`WebGPURenderer` có bắt buộc TSL thay GLSL không;** mốc "≥ r179" của `reversedDepthBuffer`.
- **Các số liệu ngoài 12 nhóm trên:** NSDI '13, AWS jitter, Cloudflare 0,003%, Romano ICSE '21, giới hạn free tier của Upstash và Vercel Hobby.

**Lỗi thiết kế agent xác minh tìm ra:** công thức layout của nhóm 04 lấy bán kính từ stars, nên vị trí đổi khi stars đổi — trái với claim "hành tinh cũ không bao giờ dịch chuyển". Mục 12 (Top 4) dùng công thức đã sửa.

## 8. Comparison Matrix

Ma trận đầy đủ (Method | Paper | Venue | Year | CORE | Citations | Gain | Latency | Complexity | Production ready) nằm trong mục 2 của từng file. Bảng dưới chỉ nêu quyết định chính và các phương án bị loại.

| Problem | Chọn | Loại (tier) |
|---|---|---|
| P1 Lấy dữ liệu | GraphQL 1 query/100 repo | REST + N call `/languages`; Octokit throttling plugin (C) |
| P2 Cache | CDN SWR + Redis XFetch + stale fallback | Hedged requests (C); circuit breaker đầy đủ (C); queue/Postgres (C) |
| P3 Abuse | Sliding window theo IP, chỉ trên cache miss | Token bucket (hoãn) |
| P4 Draw call | `InstancedMesh` + `Points` + merged lines | `BatchedMesh`, GPU-driven, occlusion culling, BVH (B/C) |
| P4 API | WebGL2 | WebGPU (B) |
| P4 Depth | near/far động + reversed-Z | `logarithmicDepthBuffer` (B) |
| P4 Picking | Analytic ray–sphere | GPU color picking, `three-mesh-bvh` (B) |
| P5 Hash | `pcg3d` số nguyên | `fract(sin())`, mulberry32, sfc32, Philox (B/C) |
| P5 Noise | Simplex 3D + fBm theo LOD | Worley, Gabor, wavelet, domain warping (B/C) |
| P5 Atmosphere | Fresnel rim | O'Neil, Bruneton–Neyret, Hillaire (B/C) |
| P6 Layout | Vogel spiral append-only | Bridson cho planet (B), circle packing động, force-directed trong galaxy đơn |
| P7 Tải trang | Shell tĩnh + lazy canvas + DOM mirror | Web Worker layout, binary payload (C) |
| P7 OG image | `next/og` | Headless Chromium (C) |
| P8 Kiến trúc | Modular monolith, engine core thuần | Microservices, `packages/ui`, Turborepo (B) |
| Test | Unit + property-based + smoke E2E | Pixel-diff WebGL (C), mutation testing (B, hoãn) |

## 9. Ranking

Chỉ S/A. Điểm do agent chấm theo rubric.

| Hạng | Phương pháp | Điểm | Tier | File |
|---|---|---|---|---|
| 1 | GPU instancing | 93 | S | 02 |
| 2 | Ở lại WebGL2 | 91 | S | 02 |
| 3 | Modular monolith, một deployable | 90 | S | 06 |
| 3 | `pcg3d` chung cho TS và GLSL | 90 | S | 03 |
| 5 | CDN cache JSON (SWR, stale-if-error, Brotli) | 87–89 | A | 01, 05 |
| 6 | `frameloop="demand"` + DPR theo frame time | 87–88 | A | 02 |
| 7 | Camera fly-to van Wijk & Nuij | 87 | A | 04 |
| 7 | CI mọi PR, trunk-based | 87 | A | 06 |
| 7 | Analytic ray–sphere picking | 87 | A | 02 |
| 10 | GraphQL 1 query/trang | 86 | A | 01 |
| 10 | XFetch trong Redis | 86 | A | 01 |
| 10 | Vogel spiral append-only | 86 | A | 04 |
| 10 | Time Machine: scrubber + staged + biểu đồ tĩnh | 86 | A | 04 |
| 10 | near/far động | 86 | A | 02 |
| 15 | Static shell + lazy canvas | 85 | A | 05 |
| 15 | TypeScript strict + Zod ở trust boundary | 85 | A | 06 |
| 15 | Node.js runtime | 85 | A | 06 |
| 15 | Simplex 3D + fBm theo LOD | 84–85 | A | 03 |
| 15 | Fresnel rim + wrapped diffuse | 85 | A | 03 |
| 20 | DOM mirror | 84 | A | 05 |
| 20 | 2.5D + 2D fallback + search | 84 | A | 04 |
| 20 | Test pyramid, E2E chỉ smoke | 84 | A | 06 |
| 20 | Property-based testing | 84 | A | 06 |
| 24 | Stale fallback | 83 | A | 01 |
| 24 | Sliding window rate limit | 83 | A | 01 |
| 24 | Functional core / imperative shell | 83 | A | 06 |
| 24 | Transient state (Zustand `getState` trong `useFrame`) | 83 | A | 05 |
| 24 | OG image bằng `next/og` | 83 | A | 05 |
| 29 | `prefers-reduced-motion` + Pause | 82 | A | 05 |
| 29 | Bảo vệ token + chống abuse | 82 | A | 06 |
| 31 | `schemaVersion` trong cache key | 81 | A | 06 |
| 31 | Time Machine data hai tầng | 81 | A | 01 |
| 31 | Monorepo pnpm workspace | 81 | A | 06 |
| 31 | Server normalize, layout thuần có seed | 81 | A | 05 |
| 35 | Backoff full jitter + gate theo rate-limit reset | 80 | A | 01 |
| 35 | RUM | 80 | A | 05 |
| 35 | Log size + màu OKLCH + Okabe–Ito | 80–84 | A | 03 |

## 10. Recommended Methods — quyết định khi các báo cáo mâu thuẫn

| Mâu thuẫn | Quyết định | Lý do |
|---|---|---|
| 03: log-spiral theo repo ID · 04: Vogel theo thứ tự tạo | **Vogel append-only** cho hành tinh; log-spiral chỉ cho starfield trang trí | Vị trí mã hoá `created_at` (03 tự nêu vị trí ngẫu nhiên bỏ phí kênh chính xác nhất); cùng toạ độ dùng cho 2D fallback và OG image; hành tinh cũ không dịch chuyển |
| 02, 03: shader/renderer trong `galaxy-engine` · 06: chuyển ra `apps/web` | **`apps/web/scene/`** | Engine không được phụ thuộc Three.js nếu muốn dùng cho CLI/Action |
| 04: GSAP tween · 05: bỏ GSAP | **Bỏ GSAP**; chạy interpolator van Wijk trong `useFrame` | Bớt một dependency; R3F khuyến nghị animate trong frame loop |
| 03: `pcg3d` · 04: `prng.ts` · 05: seed từ username | **`pcg3d`**, seed thiên hà từ **user ID** | Một thuật toán; login đổi được, ID thì không |
| 01: `s-maxage=300` · 05: `s-maxage=3600` | **300** lúc đầu | Redis đứng sau đã có soft TTL 1 giờ; cả hai con số đều là Estimated, chỉnh theo benchmark |
| 05: bật Cache Components · tương tác với `Cache-Control` thủ công chưa xác minh | **Chưa bật** ở MVP | Header CDN trên Route Handler là cache chính, đã đủ |
| Spec: Turborepo · 06: tier B | **Chỉ pnpm workspace** | Quy tắc chỉ nhận S/A; thêm khi CI > ~5 phút (Estimated) |

## 11. Repository Mapping

Cấu trúc MVP đề xuất (khác spec ở chỗ có đánh dấu):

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
│   ├── scene/                                 # KHÁC SPEC: từ galaxy-engine/{renderers,shaders}
│   │   ├── PlanetInstances.tsx  MoonInstances.tsx  Starfield.tsx  OrbitLines.tsx  HeroPlanet.tsx
│   │   └── shaders/{planet.vert,planet.frag,atmosphere.frag}.glsl, lib/{hash,snoise3,fbm}.glsl
│   ├── components/{GalaxyCanvasLazy,GalaxyCanvas,CameraRig,GalaxyOutline,GalaxyMap2D,TimeMachine,WebVitals}.tsx
│   ├── stores/{galaxyStore,qualityStore}.ts
│   ├── hooks/{useReducedMotion,useFrameStats}.ts
│   └── e2e/galaxy.spec.ts
├── packages/
│   ├── galaxy-schema/      # Zod schema, SCHEMA_VERSION, GENERATOR_VERSION, language-colors.json
│   ├── galaxy-engine/      # thuần: dependencies = [galaxy-schema]
│   │   ├── generators/{seed,planet,mapping,galaxy,timeline}.ts
│   │   ├── algorithms/{layout,raySphere,links}.ts
│   │   └── physics/cameraPath.ts
│   └── github-sdk/         # client.ts, queries.ts, repositories.ts, contributions.ts, cache.ts (interface)
├── docs/  .github/workflows/ci.yml  pnpm-workspace.yaml
└── GOAL.md  lessons.md  HANDOFF.md
```

Cắt hoặc hoãn so với spec: `packages/ui`, `docker-compose.yml`, `tests/` ở root, `turbo.json`, Postgres, `/api/compare`, `/api/explore`, `/api/timeline` (Phase 2+).

| Phương pháp | File · function |
|---|---|
| CDN cache | `api/_lib/cache-headers.ts: cacheControl(kind)`; `api/galaxy/[username]/route.ts: GET()` |
| XFetch + stale | `github-sdk/cache.ts: getOrRevalidate(key, loader, {softTtl, hardTtl, beta})`, `shouldRefreshEarly()`; adapter Upstash ở `api/_lib/redis-cache.ts` |
| GraphQL | `github-sdk/repositories.ts: fetchUserGalaxy(username, {maxRepos})`, `paginateRepositories()`; `queries.ts` |
| Timeout, backoff, gate | `github-sdk/client.ts: githubFetch()`, `backoffDelay()`, `readRateLimit()` |
| Rate limit | `api/_lib/rate-limit.ts: enforceRateLimit(request, bucket)` |
| Schema + version | `galaxy-schema`: `Galaxy`, `Planet`, `Moon`, `Connection`, `SCHEMA_VERSION`; cache key `gg:v{n}:galaxy:{login}` |
| Hash | `galaxy-engine/generators/seed.ts: pcg3d()`, `seedFromRepoId()`, `rand01(seed, channel)`; `scene/shaders/lib/hash.glsl` |
| Layout | `galaxy-engine/algorithms/layout.ts: layoutGalaxy(repos, seed)` |
| Mapping | `galaxy-engine/generators/mapping.ts: planetRadius()`, `planetEmissive()`, `languageColor()` |
| Instancing | `scene/PlanetInstances.tsx`, `MoonInstances.tsx`, `Starfield.tsx`, `OrbitLines.tsx` |
| Picking | `galaxy-engine/algorithms/raySphere.ts`; override `raycast` trong `PlanetInstances.tsx` |
| Adaptive quality | `components/GalaxyCanvas.tsx`; `stores/qualityStore.ts` |
| Depth | `components/CameraRig.tsx` (near/far), `GalaxyCanvas.tsx` (`reversedDepthBuffer`) |
| Camera | `galaxy-engine/physics/cameraPath.ts: flyToPath(from, to)` |
| Lazy canvas | `components/GalaxyCanvasLazy.tsx`: `dynamic(() => import('./GalaxyCanvas'), { ssr: false })` |
| DOM mirror | `components/GalaxyOutline.tsx` |
| OG image | `api/og/[username]/route.tsx` |
| RUM | `components/WebVitals.tsx`, `hooks/useFrameStats.ts`, `api/rum/route.ts` |

## 12. Implementation Design — TOP 5 (80% cải thiện, 20% công sức)

> Nếu đây là production system phục vụ traffic lớn, thay đổi nào mang lại 80% improvement với 20% effort?

Với traffic lớn, giới hạn cứng đầu tiên là 5.000 point/giờ của một PAT, sau đó là draw call ở client. Năm thay đổi dưới đây xử lý hai giới hạn đó và khoá các quyết định khó đổi về sau.

### 1 — Cache hai tầng: CDN (SWR) + Redis (XFetch, stale fallback) · Priority P0

- **Problem:** P1, P2. Mỗi lượt xem chạm GitHub thì quota hết ở vài nghìn lượt/giờ.
- **Research evidence:** RFC 5861 định nghĩa `stale-while-revalidate` và `stale-if-error`. XFetch (PVLDB 2015) trên trace Goodreads: không stampede nào lớn hơn 8, không cần tune theo request rate.
- **Implementation location:** `api/galaxy/[username]/route.ts`, `api/_lib/cache-headers.ts`, `github-sdk/cache.ts`.
- **Strategy:**
  1. 200: `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800`. 404: `s-maxage=300`. 5xx/429: `no-store`.
  2. Username về lowercase (redirect 308); route không đọc cookie.
  3. Redis lưu `{value, delta, softExpiry}`, TTL vật lý 7 ngày. Trả ngay nếu `now − delta·β·ln(rand()) < softExpiry`; ngược lại trả giá trị cũ và refresh trong `after()`.
  4. Loader lỗi mà còn giá trị cũ → trả `{stale: true}` + header `X-GitGalaxy-Stale: 1`.
  5. Cache key có `SCHEMA_VERSION`; đọc cache qua `safeParse`, fail thì coi như miss.
- **Expected improvement:** phần lớn request lặp không chạm function, Redis hay GitHub — Estimated impact. Mọi TTL là Estimated.
- **Risk:** dữ liệu cũ tối đa `s-maxage + SWR`; CDN cache theo region, traffic thưa vẫn MISS; bump `SCHEMA_VERSION` làm lạnh toàn bộ cache.

### 2 — GraphQL một query mỗi 100 repo + client chịu lỗi + rate limit · Priority P0

- **Problem:** P1, P3.
- **Research evidence:** SANER 2019: GraphQL giảm 94% số field và 99% số byte (median) so với REST. AWS: backoff có jitter giảm hơn nửa số call. GitHub docs: chờ theo `retry-after` / `x-ratelimit-reset`.
- **Implementation location:** `github-sdk/{queries,repositories,client}.ts`, `api/_lib/rate-limit.ts`.
- **Strategy:**
  1. Một query `user{ repositories(first:100, after:$cursor, ownerAffiliations:[OWNER], privacy:PUBLIC){…languages(first:5)} }`, phân trang tuần tự, dừng ở `maxRepos = 1000`.
  2. `AbortSignal.timeout(8000)`; retry tối đa 2 lần, chỉ lỗi mạng/5xx, full jitter, ở một tầng duy nhất.
  3. 403/429: ghi `gh:blocked_until` vào Redis; mọi instance đọc key này trước khi gọi GitHub, còn hạn thì đi nhánh stale.
  4. `Ratelimit.slidingWindow(30, '60 s')` theo IP, chỉ trên đường cache miss; chạy log-only 1 tuần trước khi chặn.
  5. Username validate bằng schema trước mọi lời gọi; token là fine-grained PAT read-only, chỉ ở env server.
- **Expected improvement:** ~10 round trip thay vì ~1.000+ cho user 1.000 repo — Estimated impact, suy từ cấu trúc API.
- **Risk:** query nặng có thể chạm timeout 10s của GitHub (giảm `first` xuống 50); IP dùng chung bị chặn nhầm; số command Upstash mỗi lần check chưa xác minh.

### 3 — Instancing + WebGL2 + chất lượng thích ứng · Priority P0

- **Problem:** P4.
- **Research evidence:** GPU Gems 2 ch.3; docs three.js và R3F. Hai phép đo forum (một máy desktop): 10k instance vẫn 60 FPS; `WebGPURenderer` tốn 9,7 ms CPU so với 4,5 ms và first frame 167 ms so với 32 ms trên scene 4.000 mesh. Không có phép đo mobile.
- **Implementation location:** `apps/web/scene/*`, `components/GalaxyCanvas.tsx`, `stores/qualityStore.ts`.
- **Strategy:**
  1. Một `InstancedMesh` cho hành tinh, một cho moon (tối đa 8 moon/hành tinh), một `Points` cho starfield, một `LineSegments` cho quỹ đạo.
  2. Dữ liệu per-planet qua `InstancedBufferAttribute` (`aColor`, `aSeed`, `aFlags`); bán kính nằm trong instance matrix.
  3. Một `useFrame` ghi thẳng vào `Float32Array`; không `new` và không `setState` trong frame loop.
  4. `<PerformanceMonitor>` chỉnh `dpr` trong `[1, 2]` (mobile `[0.75, 1.5]`); `onFallback` → 2D map.
  5. `frameloop="demand"` khi quỹ đạo tắt, tab ẩn hoặc `prefers-reduced-motion`.
  6. Picking: override `raycast` bằng ray–sphere giải tích.
  7. `near = max(0.01, d·0.01)`, `far = d + 2·galaxyRadius`; bật `reversedDepthBuffer`.
- **Expected improvement:** dưới 10 draw call thay vì hơn 1.000 — Estimated impact.
- **Risk:** mọi hành tinh chung một material; reversed depth trên WebGL còn mới, phải thử Safari iOS và Android; GLSL có thể phải port nếu sau này chuyển WebGPU.

### 4 — Engine core thuần, tất định: `pcg3d` + Vogel append-only + schema có version · Priority P0

- **Problem:** P5, P6, P8. Đây là quyết định khó đổi nhất: link đã chia sẻ phụ thuộc vào output của generator.
- **Research evidence:** Jarzynski & Olano (JCGT 2020): `pcg3d` nằm trên Pareto frontier chất lượng/tốc độ; GLSL ES 3.00 đảm bảo `uint` 32 bit wrap. Parnas 1972 và các nghiên cứu architecture smell về interface không ổn định. HotOS '23: phần lớn catastrophic failure được trích là do cross-version interaction.
- **Implementation location:** `packages/galaxy-engine`, `packages/galaxy-schema`.
- **Strategy:**
  1. `galaxy-engine` chỉ phụ thuộc `galaxy-schema`. Cấm `react`, `three`, `fetch`, `Date.now`, `Math.random`. Một test assert danh sách `dependencies`.
  2. `pcg3d` cùng thuật toán ở TS (`Math.imul`, `>>> 0`) và GLSL. Seed = hai u32 từ repo ID. Mỗi tham số một `channel` cố định, không bao giờ đánh số lại.
  3. Quyết định rời rạc (loại hành tinh, số moon, ring) tính ở CPU; shader chỉ làm noise.
  4. Layout: sort `(created_at, id)`; `r_n = c·√(n + ½)`, `θ_n = n·2,39996323 + θ_0(seed)`, với `c` cố định suy từ `Rmax`. Vị trí chỉ phụ thuộc chỉ số `n`, **không phụ thuộc stars**. Đây là bản sửa của báo cáo này: công thức gốc của nhóm 04 (`A_n` cộng dồn theo bán kính) làm hành tinh dịch chuyển khi stars đổi.
  5. `GENERATOR_VERSION` và `SCHEMA_VERSION` trong schema; golden fixture khoá output.
  6. Property test: determinism, toạ độ hữu hạn, không chồng lấn, số planet = số repo.
- **Expected improvement:** engine chạy được ở Node, CLI, Action, OG route mà không sửa; test không cần GPU — Estimated impact.
- **Risk:** khoảng cách ô cố định theo `Rmax` làm thiên hà thưa quanh hành tinh nhỏ; giá trị `c` chưa được tính hay thử, phải chọn bằng test "số cặp chồng lấn = 0" và chỉnh bằng mắt. Driver GPU có thể lệch spec. Repo bị xoá làm mọi hành tinh sau nó lùi một ô (hoặc giữ ô trống nếu lưu được danh sách ID đã thấy).

### 5 — Shell tĩnh + canvas tải lười + DOM mirror · Priority P1

- **Problem:** P7, P10.
- **Research evidence:** Next.js docs về lazy loading; WCAG 2.2 SC 1.1.1, 2.1.1, 2.2.2 (Level A); MDN: canvas không expose cho công cụ accessibility. Không có phép đo có đối chứng nào trên stack Next.js + R3F.
- **Implementation location:** `app/galaxy/[username]/page.tsx`, `components/{GalaxyCanvasLazy,GalaxyCanvas,GalaxyOutline,GalaxyMap2D}.tsx`.
- **Strategy:**
  1. Chỉ `GalaxyCanvas.tsx` và `apps/web/scene/` được import `three`; lint `no-restricted-imports` giữ điều đó.
  2. `GalaxyCanvasLazy` là Client Component duy nhất gọi `dynamic(..., { ssr: false })`, placeholder full-viewport.
  3. `GalaxyOutline` render ở server: `<h1>`, tóm tắt, `<ul>` repo theo ngôn ngữ, mỗi repo một `<button>`; bấm thì camera bay tới.
  4. `<canvas aria-hidden>`; vùng `aria-live` báo hành tinh đang chọn; nút Pause luôn hiển thị.
  5. `GalaxyMap2D` (SVG từ `layoutGalaxy`) là fallback khi không có WebGL và là thân của OG image.
- **Expected improvement:** LCP là text trong HTML, không phụ thuộc chunk 3D — Estimated impact.
- **Risk:** 1.000 repo = 1.000 nút DOM (hiện top N + "Show all"); thêm một request cho chunk canvas.

## 13. Migration Plan

Greenfield nên không có migration dữ liệu. Thứ tự dựng để mỗi bước chạy được độc lập:

1. `galaxy-schema` → `galaxy-engine` (thuần, test bằng Vitest, chưa cần browser).
2. `github-sdk` với fixture; sau đó Route Handler + cache.
3. `apps/web` shell + `GalaxyOutline` + `GalaxyMap2D` (đã dùng được, chưa có 3D).
4. `scene/` instanced + camera.
5. OG image, RUM, CI budget.

Hai thứ phải khoá trước khi public vì đổi sau sẽ phá link đã chia sẻ: `GENERATOR_VERSION` (thứ tự channel của `pcg3d`, công thức layout) và hình dạng `SceneDescription`.

## 14. Benchmark Plan

Chưa có baseline vì chưa có code. Baseline là bản ngây thơ dựng trong cùng harness.

**KPI "cached load < 1s" tách thành:** LCP, time-to-first-planet (`performance.mark` ở frame đầu có instance), INP, CLS, frame time p50/p95/p99.

| Lĩnh vực | Baseline | Variant | Đo |
|---|---|---|---|
| Data | REST, không cache | A: GraphQL · B: + Redis TTL · C: + XFetch + CDN SWR | GitHub call/galaxy, `x-ratelimit-used`, TTFB p50/p95/p99 tách HIT/MISS/STALE, tỉ lệ `x-vercel-cache: HIT`, Redis command/ngày, số recompute đồng thời khi hết hạn |
| Render | 1 `<mesh>`/hành tinh | A: `InstancedMesh` · B: + DPR thích ứng · C: orbit trong vertex shader | FPS, frame time p50/p95/p99, draw call, JS heap, GPU memory, time-to-first-frame; 100/1.000/5.000 hành tinh; desktop và mobile tầm trung |
| Layout | — | Vogel append-only | Thời gian 100/1.000/5.000 (desktop, CPU throttle 4x); số cặp chồng lấn = 0; độ dịch chuyển hành tinh cũ = 0 |
| Determinism | — | `pcg3d` TS so với GLSL | Golden vector trên Chrome/Firefox/Safari, desktop và mobile |
| Shader | Màu phẳng | 2 và 4–5 octave | ms/frame theo số octave |
| Load | Import `three` tĩnh | Lazy canvas | JS gzip của route, LCP, TBT, CLS (Lighthouse, median 5 lần) |
| OG | — | `next/og` | Thời gian sinh p50/p95/p99 với 10/100/1.000 repo |
| Ops | — | — | Cold start p50/p95/p99, Active CPU-giờ/tháng, CI duration, flaky rate |

Ngưỡng nâng cấp đã định trước: layout > 50 ms ở throttle 4x → Web Worker; cập nhật matrix > 1 ms ở 5.000 hành tinh trên mobile → orbit trong vertex shader; CI > ~5 phút → Turborepo; cold stampede đo được → bật lock.

## 15. Risk Analysis

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Một PAT dùng chung, hết quota khi viral | Cao | Top 1 + Top 2; khi quota thấp chỉ phục vụ stale; Phase 4: GitHub App/OAuth theo visitor |
| Free tier: Upstash 500K command/tháng, Vercel Hobby 4 CPU-giờ | Trung bình | Rate limit chỉ trên cache miss; RUM lấy mẫu 10–25%; OG cache dài |
| Điều khoản phi thương mại của Vercel Hobby | Chưa xác minh được | Đọc điều khoản trước khi public |
| Không có số đo mobile | Trung bình | Benchmark tuần 2 trên thiết bị thật; 2D fallback có sẵn |
| Đổi generator làm vỡ link đã chia sẻ | Cao | `GENERATOR_VERSION` + golden fixture |
| API GitHub cho star history thay đổi | Trung bình | Time Machine tầng 1 chỉ dùng `createdAt`, gắn nhãn `simulated` |
| Bằng chứng về 3D lẫn lộn (3D có thể giảm spatial memory) | Trung bình | 2.5D, search, DOM mirror, 2D map |
| Điểm số là đánh giá chủ quan của agent | — | Dùng để xếp thứ tự, không phải để chứng minh |

## 16. Implementation Priority

| Phase | Ngày | Nội dung |
|---|---|---|
| **1 — Quick Wins** | 1–10 | pnpm workspace + CI; `galaxy-schema` (Zod, version); `pcg3d` + golden test; `layoutGalaxy`; GraphQL + `githubFetch`; CDN header + `getOrRevalidate` (XFetch + stale); rate limit log-only; Node runtime; log JSON + `/api/health` |
| **2 — Architecture** | 11–20 | Scene instanced, picking, depth, DPR thích ứng; shell tĩnh + lazy canvas + `GalaxyOutline` + `GalaxyMap2D`; camera van Wijk; simplex + Fresnel; mapping màu; `prefers-reduced-motion` |
| **3 — Advanced** | 21–30 | OG image; RUM + byte budget CI; Time Machine tầng 1 (scrubber, staged); property test; lock cold-miss nếu đo thấy cần; benchmark trên mobile thật |
| **4 — Experimental** | Sau v0.1.0 | Star history tầng 2; Galaxy Comparison; `d3-force-3d` cho GitHub Universe; WebGPU; Postgres/queue theo điều kiện kích hoạt; CLI/Action/embed; mutation testing |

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
    subgraph NextJS[Next.js — một deployable, Node runtime]
      Page[app/galaxy/username/page.tsx]
      API[api/galaxy · api/og · api/rum · api/health]
      Lib[_lib: cache-headers, rate-limit, redis-cache]
    end
  end

  subgraph Packages[packages — thuần TypeScript]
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
  alt CDN HIT hoặc STALE
    C-->>B: JSON (STALE: revalidate nền)
  else MISS
    C->>R: forward
    R->>R: validate username
    R->>K: GET gg:v{n}:galaxy:{login}
    alt fresh
      K-->>R: value
    else XFetch kích hoạt hoặc quá soft TTL
      K-->>R: value cũ
      R-->>C: trả value cũ
      R->>G: refresh trong after()
    else cold miss
      R->>K: rate limit theo IP
      R->>G: GraphQL, timeout 8s, backoff + jitter
      alt GitHub lỗi hoặc bị chặn
        R-->>C: stale nếu có, không thì 5xx no-store
      else OK
        R->>K: SET {value, delta, softExpiry}
      end
    end
    R-->>C: JSON + Cache-Control
    C-->>B: JSON
  end
```

### Data flow

`GitHub GraphQL → Zod validate → normalize (Galaxy, Planet, Moon) → JSON gọn, không toạ độ → cache → client → layoutGalaxy(repos, seed) → Float32Array → instanceMatrix → GPU`

Cùng `layoutGalaxy` phục vụ scene 3D, `GalaxyMap2D` và OG image.

| Hạng mục | Thiết kế |
|---|---|
| Storage | Không có database. Redis là nơi bền duy nhất; mọi key có TTL và version. Postgres chỉ khi đạt điều kiện kích hoạt ở 06 R10 |
| Cache | Ba tầng: CDN (SWR, stale-if-error, negative 404) → Redis (XFetch, soft/hard TTL) → TanStack Query phía client |
| Queue | Không có. `after()` cho việc sau response; cron GitHub Actions nếu cần refresh định kỳ |
| Search | Lọc phía client trên danh sách repo đã tải |
| AI layer | Không có |
| Observability | Một dòng JSON log mỗi request (`route`, `status`, `durationMs`, `cacheHit`, `cold`, `ghRemaining`); `/api/health`; RUM lấy mẫu vào Redis `HINCRBY`. OpenTelemetry hoãn |
| Scaling | Ngang: CDN hấp thụ đọc. Giới hạn cứng: quota một PAT → Phase 4 dùng GitHub App hoặc OAuth theo visitor. Client: tăng số hành tinh bằng orbit trong vertex shader, sau đó LOD |

## 18. References

Record đầy đủ (Title, Authors, Year, Venue, CORE, Citations, DOI, URL, GitHub, Benchmark, Key contribution) nằm ở mục "References" của từng file 01–06. Báo cáo này không chép lại để tránh sai lệch khi sao chép; mục 6 liệt kê các nguồn chính.
