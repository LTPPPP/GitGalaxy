# 06 — Software Architecture, Maintainability, Testing & Operations

> Phạm vi: research agent 6/6 cho GitGalaxy (repo greenfield, solo dev, MVP 30 ngày, $0/tháng).
> Ngày tra cứu: 2026-12-22. Citation count lấy từ **Semantic Scholar Graph API** (ngày 2026-12-22); Google Scholar **không** được tra. CORE rank lấy từ `portal.core.edu.au` (nguồn CORE2023). CORE không xếp hạng journal/magazine nên các journal ghi `N/A`.
> Quy ước: mọi con số không đến từ nguồn đã đọc đều ghi **"Estimated impact"**. Trường nào không xác minh được ghi **"Chưa xác minh được"**.
> Thang điểm (0–100): Scientific credibility 20 (SC) · Experimental evidence 20 (EE) · Production adoption 15 (PA) · Performance improvement 15 (PI) · Compatibility 15 (CO) · Implementation complexity 10 (IC, đơn giản = cao) · Maintenance cost 5 (MC, thấp = cao). Tier: S 90–100, A 80–89, B 70–79, C <70. Chỉ khuyến nghị S/A.

---

## 1. Problems

| # | Vấn đề | Câu hỏi cần trả lời |
|---|---|---|
| P1 | Modular monolith trong monorepo, không microservices | Có bằng chứng thực nghiệm ủng hộ không? Monorepo + build cache có đáng không ở quy mô solo? |
| P2 | Package boundaries để `@gitgalaxy/engine` dùng được ngoài website | Dependency rule nào, enforce bằng gì, cấu trúc dự kiến có chỗ nào vi phạm? |
| P3 | Data contract GitHub → schema → engine | Validate ở đâu, version payload cache thế nào, type system giảm bug bao nhiêu? |
| P4 | Testing cho generator deterministic + UI WebGL | PBT, golden, mutation, pyramid/trophy, flaky test, CI |
| P5 | Vận hành serverless $0 | Edge vs Node, cold start, observability, SLO, bảo vệ GitHub token, abuse, OSS health |
| P6 | Khi nào cần Postgres/queue/background job | Time Machine snapshots và `/api/explore` gallery |

---

## 2. Candidate methods (bảng so sánh theo từng problem)

Cột Score ghi tổng; breakdown `SC/EE/PA/PI/CO/IC/MC` ở dòng dưới mỗi bảng.

### P1 — Monolith vs microservices, monorepo, build caching

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result (đã đọc từ nguồn) | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **1a. Modular monolith, 1 deployable (Next.js Route Handlers)** | Ghemawat et al., "Towards Modern Development of Cloud Applications" | HotOS '23 | 2023 | A | 27 | App 11 microservices, 10 000 QPS: prototype 28 cores / 2.66 ms median vs baseline 78 cores / 5.47 ms; co-locate cả 11 component vào 1 process: 9 cores / 0.38 ms. Abstract: latency tới 15×, cost tới 9× | Thấp | Có (Service Weaver OSS; Vercel = 1 deployable) | **90** | **S** |
| ↳ bằng chứng bổ sung | Blinowski, Ojdowska, Przybyłek, "Monolithic vs. Microservice Architecture: A Performance and Scalability Evaluation" | IEEE Access | 2022 | N/A (journal) | 257 | Abstract: (1) trên 1 máy, monolith nhanh hơn bản microservice; (3) vertical scaling cost-effective hơn horizontal trên Azure; (4) scale-out quá một ngưỡng làm giảm hiệu năng | — | — | — | — |
| ↳ case study | Segment/Twilio, "Goodbye Microservices" (A. Noonan) | Engineering blog | 2018 | N/A | N/A | 140+ services → 1 service; cải tiến shared library: 32 (thời microservices) → 46 (1 năm sau monolith). Trade-off: fault isolation kém hơn, in-memory cache kém hiệu quả | — | — | — | — |
| ↳ case study | Shopify, "Deconstructing the Monolith" (K. Westeinde) | Engineering blog | 2019 | N/A | N/A | Chọn modular monolith thay microservices; enforce boundary bằng tool nội bộ Wedge trong CI. Không công bố số đo hiệu năng | — | — | — | — |
| ↳ case study | Prime Video, "Scaling up the Prime Video audio/video monitoring service and reducing costs by 90%" (M. Kolny) | Engineering blog | 2023 | N/A | N/A | Cost hạ tầng giảm >90% khi gộp về 1 ECS task — **chỉ đọc qua InfoQ, trang gốc redirect: "Chưa xác minh được" từ nguồn gốc** | — | — | — | — |
| **1b. Monorepo (pnpm workspace)** | Potvin & Levenberg, "Why Google stores billions of lines of code in a single repository" | CACM | 2016 | N/A (journal) | 199 | Mô tả định tính ở quy mô Google; không có số đo áp dụng cho solo repo | Thấp | Có | **81** | **A** |
| ↳ | Jaspan et al., "Advantages and Disadvantages of a Monolithic Repository: A Case Study at Google" | ICSE-SEIP '18 | 2018 | A* (ICSE; track SEIP không xếp riêng) | 33 | Survey + log tool: ưu điểm chính là codebase visibility và dependency management tập trung; multi-repo linh hoạt toolchain, access control, stability tốt hơn | — | — | — | — |
| ↳ | Brito, Terra, Valente, "Monorepos: A Multivocal Literature Review" | VEM workshop (arXiv 1810.09477) | 2018 | Chưa xác minh được | 9 | Lợi ích: dependency đơn giản, phối hợp thay đổi, refactor dễ. Thách thức: code health, độ phức tạp, đầu tư tooling. Chủ yếu grey literature | — | — | — | — |
| 1c. Turborepo task cache + `--affected` + Vercel Remote Cache | Turborepo docs; Vercel Remote Caching docs | Official docs | 2026 | N/A | N/A | Không có benchmark độc lập. Docs: cache hit restore `outputs` + replay log; Remote Cache free mọi plan, Hobby fair-use 100 GB upload/tháng, 100 request/phút, artifact hết hạn sau 7 ngày. Docs tự cảnh báo cache có thể chậm hơn chạy thật với task rất nhanh | Thấp–TB | Có | **70** | **B** |
| ↳ bằng chứng gián tiếp | Memon et al., "Taming Google-Scale Continuous Testing" | ICSE-SEIP '17 | 2017 | A* (ICSE) | 265 | Chỉ xác minh metadata; số liệu trong bài "Chưa xác minh được" | — | — | — | — |
| 1d. Microservices (API riêng, worker riêng) | Ghemawat C1–C5; Blinowski | — | — | — | — | Xem 1a: tốn hơn, chậm hơn ở quy mô nhỏ; C2 trích nghiên cứu >100 catastrophic failure ở 8 hệ thống: 2/3 do tương tác giữa nhiều version | Cao | Có | **47** | **C** |
| 1e. Polyrepo (engine tách repo riêng từ đầu) | Jaspan et al. | ICSE-SEIP '18 | 2018 | A* | 33 | Lợi ích multi-repo (access control, toolchain riêng) không áp dụng cho solo dev | TB | Có | **55** | **C** |

Breakdown: 1a 16/16/15/13/15/10/5 · 1b 17/14/15/8/15/8/4 · 1c 10/9/13/11/15/8/4 · 1d 14/12/13/5/2/1/0 · 1e 13/10/13/5/6/5/3.

### P2 — Package boundaries, coupling

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **2a. Functional core / imperative shell + ports-and-adapters dependency rule** (engine core thuần, không React/Three/network; renderer là adapter) | Parnas, "On the criteria to be used in decomposing systems into modules" | CACM | 1972 | N/A (journal) | 5221 | Lập luận thiết kế (information hiding), không phải thực nghiệm | Thấp | Có | **83** | **A** |
| ↳ | Cockburn, "Hexagonal (Ports & Adapters) Architecture" | HaT Technical Report 2005.02 | 2005 | N/A | Chưa xác minh được | Pattern, không có số đo | — | — | — | — |
| ↳ thực nghiệm | Mo, Cai, Kazman, Xiao, Feng, "Architecture Anti-Patterns: Automatically Detectable Violations of Design Principles" | IEEE TSE | 2019 (DOI) / 2021 (issue) | N/A (journal) | 77 | 19 dự án lớn: file dính anti-pattern error-prone và change-prone hơn; càng nhiều anti-pattern càng tệ; **Unstable Interface** và **Crossing** đóng góp nhiều nhất | — | — | — | — |
| ↳ thực nghiệm | Le, Link, Shahbazian, Medvidović, "An Empirical Study of Architectural Decay in Open-Source Software" | ICSA '18 | 2018 | A | 98 | 421 version của 8 hệ thống OSS: architectural smell gắn với implementation issue và commit tốn công bảo trì hơn | — | — | — | — |
| ↳ thực nghiệm | MacCormack & Sturtevant, "Technical debt and system architecture: The impact of coupling on defect-related activity" | Journal of Systems and Software | 2016 | N/A (journal) | 50 | Abstract/số liệu: **Chưa xác minh được** (ScienceDirect 403) | — | — | — | — |
| 2b. Boundary lint bằng tool (dependency-cruiser `forbidden` rules trong CI) | dependency-cruiser README (MIT); Shopify Wedge | OSS tool / blog | — | N/A | N/A | Không có số đo; Shopify dùng cách tương tự trong CI | Thấp | Có | **72** | **B** |
| 2c. `turbo boundaries` (tags allow/deny) | Turborepo docs | Official docs | 2026 | N/A | N/A | Docs ghi rõ "experimental" | Thấp | **Chưa** (experimental) | **62** | **C** |
| 2d. Clean/Hexagonal đầy đủ trong mọi package (interface cho mọi thứ, DI container) | Cockburn 2005 | Tech report | 2005 | N/A | — | Không có bằng chứng lợi ích ở quy mô 1 dev; Mo et al. cho thấy interface không ổn định là nguồn lỗi lớn nhất → thêm interface sớm là thêm rủi ro | Cao | Có | **52** | **C** |

Breakdown: 2a 18/15/13/9/15/8/5 · 2b 12/11/13/8/15/9/4 · 2c 10/7/9/8/15/9/4 · 2d 14/8/12/5/8/3/2.

### P3 — Data contract, validation, versioning

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **3a. TypeScript `strict` + schema-first runtime validation (Zod, `z.infer`) tại trust boundary** | Gao, Bird, Barr, "To Type or Not to Type: Quantifying Detectable Bugs in JavaScript" | ICSE '17 | 2017 | A* | 101 | 400 public bug: Flow bắt 59, TypeScript 58 → ~15% (CI 95%: 11.5–18.5%). Đánh giá bảo thủ vì bug đã qua test + review | Thấp | Có | **85** | **A** |
| ↳ đối chứng | Ray et al., "A large scale study of programming languages and code quality in GitHub" | FSE '14 | 2014 | A* | 535 | Bị reproduction bên dưới phản bác một phần | — | — | — | — |
| ↳ đối chứng | Berger et al., "On the Impact of Programming Languages on Code Quality: A Reproduction Study" | ACM TOPLAS | 2019 | N/A (journal) | 77 | Reanalysis: số ngôn ngữ có liên hệ với defect giảm từ 11 xuống 4, effect size "exceedingly small" → không nên phóng đại lợi ích của type system | — | — | — | — |
| ↳ chuẩn bảo mật | OWASP API Security Top 10 2023 — API10:2023 Unsafe Consumption of APIs | OWASP | 2023 | N/A | N/A | Chuẩn ngành, không có số đo | — | — | — | — |
| **3b. `schemaVersion` trong cache key + validate khi đọc, fail = cache miss** | Ghemawat et al. (C2, atomic rollout) | HotOS '23 | 2023 | A | 27 | Bài trích nghiên cứu >100 catastrophic failure / 8 hệ thống: 2/3 do tương tác cross-version. Payload cache cũ đọc bởi deploy mới chính là tương tác cross-version | Rất thấp | Có | **81** | **A** |
| 3c. Valibot thay Zod | Valibot docs | — | — | N/A | N/A | **Chưa xác minh được** (không fetch docs trong phiên này) | Thấp | Có | **74** | **B** |
| 3d. JSON Schema viết tay + validator riêng | JSON Schema; Zod docs (`z.toJSONSchema()`, Zod 4) | Official docs | 2026 | N/A | N/A | Zod 4 convert sang JSON Schema native → không cần viết tay 2 nguồn | TB | Có | **68** | **C** |

Breakdown: 3a 17/15/15/10/15/9/4 · 3b 14/12/14/11/15/10/5 · 3c 12/10/13/10/15/9/5 · 3d 13/9/14/8/13/7/4.

### P4 — Testing & CI

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **4a. Property-based testing (fast-check) cho generator/algorithm** | Claessen & Hughes, "QuickCheck: a lightweight tool for random testing of Haskell programs" | ICFP '00 | 2000 | A | 1637 | Bài giới thiệu tool, không có so sánh defect rate | TB | Có | **84** | **A** |
| ↳ | Goldstein, Cutler, Dickstein, Pierce, Head, "Property-Based Testing in Practice" | ICSE '24 | 2024 | A* | 66 | 30 phỏng vấn tại Jane Street: PBT giá trị nhất với code phức tạp; khó nhất là viết property + generator và đánh giá hiệu quả test. Định tính | — | — | — | — |
| ↳ tool | fast-check docs | Official docs | 2026 | N/A | N/A | Shrinking, replay bằng seed, chạy trong Vitest | — | — | — | — |
| **4b. Kim tự tháp nghiêng về unit trên core thuần; E2E Playwright chỉ smoke; không pixel-diff WebGL trong CI** | Romano et al., "An Empirical Analysis of UI-Based Flaky Tests" | ICSE '21 | 2021 | A* | 66 | 235 flaky UI test / 62 dự án: Async Wait 45.1% (web 52.0% vs mobile 32.5%), Environment 18.7%, Test Runner API 17.0%, Test Script Logic 19.1%. Cách sửa phổ biến: Remove Test 31.1% | Thấp | Có | **84** | **A** |
| ↳ | Luo, Hariri, Eloussi, Marinov, "An empirical analysis of flaky tests" | FSE '14 | 2014 | A* | 578 | 201 commit / 51 dự án; top 3 nguyên nhân: Async Wait, Concurrency, Test Order Dependency. Tỷ lệ % từng loại: **Chưa xác minh được** | — | — | — | — |
| ↳ | Playwright docs, Visual comparisons | Official docs | 2026 | N/A | N/A | "Browser rendering can vary based on the host OS, version, settings, hardware…" kể cả headless; baseline đặt tên theo browser + platform | — | — | — | — |
| ↳ | Google Testing Blog, "Just Say No to More End-to-End Tests" (M. Wacker) | Engineering blog | 2015 | N/A | N/A | Tỷ lệ 70/20/10 chỉ thấy qua phần comment của trang: **xác minh một phần** | — | — | — | — |
| **4c. CI trên mọi PR, trunk-based, build+test < ~10 phút** | DORA capability "Continuous integration" (dora.dev) | Industry research | 2016–2024 | N/A | N/A | DORA: merge vào trunk ít nhất hằng ngày, test phản hồi trong vài phút, build tối đa ~10 phút (DORA 2018), sửa build hỏng là ưu tiên số 1. Benchmark 4 keys 2024: **Chưa xác minh được** | Thấp | Có | **87** | **A** |
| ↳ | Hilton et al., "Usage, costs, and benefits of continuous integration in open-source projects" | ASE '16 | 2016 | A* | 441 | 34 544 dự án, 1 529 291 build, survey 442 dev: có bằng chứng CI giúp release thường xuyên hơn | — | — | — | — |
| ↳ | Zhao et al., "The impact of continuous integration on other software development practices" | ASE '17 | 2017 | A* | 205 | Kết quả "nuanced" hơn các claim trước đó — không phải mọi lợi ích đều rõ | — | — | — | — |
| 4d. Mutation testing (StrykerJS) cho `galaxy-engine` | Just et al., "Are mutants a valid substitute for real faults in software testing?" | FSE '14 | 2014 | A* | 748 | 357 real fault / 5 app / 321 000 LOC: mutant detection tương quan có ý nghĩa thống kê với real fault detection, độc lập với coverage | TB–Cao | Có | **76** | **B** |
| ↳ | Petrović, Ivanković, Fraser, Just, "Does Mutation Testing Improve Testing Practices?" | ICSE '21 | 2021 | A* | 80 | 14 730 562 mutant; exposure ↔ số test hunk: Spearman rs = 0.9; 1 043/1 502 (70%) bug high-priority coupled với mutant | — | — | — | — |
| ↳ | Petrović & Ivanković, "State of Mutation Testing at Google" | ICSE-SEIP '18 | 2018 | A* (ICSE) | 131 | Dùng bởi 6 000 engineer trong code review; chỉ mutate dòng thay đổi để giảm chi phí | — | — | — | — |
| 4e. Golden/snapshot test output engine (seed + fixture cố định) | Vitest snapshot | Official docs | — | N/A | N/A | **Chưa xác minh được** paper đo hiệu quả | Rất thấp | Có | **72** | **B** |
| 4f. Testing Trophy (integration-heavy) | Không tìm được nguồn peer-reviewed | — | — | — | — | **Chưa xác minh được** | — | — | **60** | **C** |
| 4g. Pixel screenshot diff WebGL trong CI | Playwright docs; Romano et al. | — | — | — | — | Rendering phụ thuộc OS/GPU → nguồn flaky dạng Environment (18.7%) | TB | Có | **52** | **C** |

Breakdown: 4a 19/15/13/11/15/7/4 · 4b 17/16/14/11/14/8/4 · 4c 17/16/15/11/15/9/4 · 4d 19/18/11/10/11/5/2 · 4e 9/8/14/11/15/10/5.

### P5 — Serverless operations $0

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **5a. Node.js runtime (Fluid compute) cho mọi Route Handler; không dùng Edge runtime** | Vercel docs: Edge Runtime (cập nhật 2026-12-14), Fluid compute (2026-11-19) | Official docs | 2026 | N/A | N/A | "Vercel recommends migrating to Node.js for improved performance and reliability"; từ Next.js 16.3 `runtime = 'edge'` deprecated; Edge code size Hobby 1 MB; Fluid: bytecode caching (Node 20+, chỉ production), pre-warming, in-function concurrency, bật mặc định cho project mới từ 2025-04-23. Không có số p50/p95 cold start trong docs | Rất thấp | Có | **85** | **A** |
| ↳ | Wang et al., "Peeking Behind the Curtains of Serverless Platforms" | USENIX ATC '18 | 2018 | A | Chưa xác minh được | >50 000 function instance trên AWS Lambda/Azure/GCF. Số cold start cụ thể: **Chưa xác minh được** | — | — | — | — |
| ↳ | Shahrad et al., "Serverless in the Wild" | USENIX ATC '20 | 2020 | A | 1074 | Chỉ xác minh metadata; số liệu: **Chưa xác minh được** | — | — | — | — |
| **5b. Bảo vệ GitHub token + chống abuse theo OWASP API Top 10 2023** (token chỉ ở server env, validate username, rate limit/IP bằng `@upstash/ratelimit`, giới hạn fan-out) | OWASP API Security Top 10 2023 (API4 Unrestricted Resource Consumption, API7 SSRF, API8 Security Misconfiguration, API10 Unsafe Consumption of APIs) | OWASP | 2023 | N/A | N/A | Không có số đo. Ràng buộc cứng đã xác minh: GitHub REST PAT 5 000 req/giờ, unauthenticated 60/giờ, secondary limit 100 concurrent, 900 points/phút REST, 2 000 points/phút GraphQL; Upstash Redis free 500K command/tháng, 250 MB, 1 database | Thấp | Có | **82** | **A** |
| 5c. Structured log + 3 SLI/SLO tối thiểu (availability, latency p50/p95/p99, GitHub quota còn lại) | Google SRE Book ch.4 "Service Level Objectives" (Jones, Wilkes, Murphy, Smith) | Sách (O'Reilly) | 2016 | N/A | Chưa xác minh được | Hướng dẫn: dùng percentile thay vì mean; càng ít SLO càng tốt. Ràng buộc: Vercel Hobby runtime log chỉ giữ 1 giờ, Drains không có trên Hobby | Thấp | Có | **78** | **B** |
| 5d. OpenTelemetry tracing (`instrumentation.ts` + `@vercel/otel`) | Next.js docs "OpenTelemetry" (2026-12-04) | Official docs | 2026 | N/A | N/A | Next.js tự instrument span root, route handler, `fetch`. Cần backend nhận trace — Hobby không có Drains | TB | Có | **70** | **B** |
| 5e. OpenSSF Scorecard action + CONTRIBUTING + good-first-issue | Zahan et al., "OpenSSF Scorecard: On the Path Toward Ecosystem-Wide Automated Security Metrics" | IEEE Security & Privacy | 2023 | N/A (magazine) | 46 | 18 check, mỗi check 0–10. Số liệu npm/PyPI chi tiết: **Chưa xác minh được** từ full text | Thấp | Có | **72** | **B** |
| ↳ | Tan, Zhou, Sun, "A first look at good first issues on GitHub" | ESEC/FSE '20 | 2020 | A* | 74 | 9 368 GFI / 816 dự án: GFI thường mất nhiều ngày hơn issue thường để giải quyết; gần một nửa GFI **không** do newcomer giải quyết | — | — | — | — |
| 5f. Health check `/api/health` | Vercel/Next.js | — | — | N/A | N/A | Không có số đo | Rất thấp | Có | **71** | **B** |

Breakdown: 5a 15/13/15/12/15/10/5 · 5b 15/12/15/13/15/8/4 · 5c 14/10/15/9/15/10/5 · 5d 13/9/14/7/14/8/5 · 5e 15/12/13/6/14/8/4.

### P6 — Postgres / queue / background job

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **6a. Redis-only (Upstash): cache payload + sorted set cho `/api/explore`** | Upstash pricing; Ghemawat et al. §8.4 ("postponing the decision") | Official docs / HotOS '23 | 2026 / 2023 | N/A / A | N/A / 27 | Free: 250 MB, 500K command/tháng, 10 GB bandwidth, 1 database | Rất thấp | Có | **80** | **A** |
| 6b. Time Machine suy ra từ lịch sử GitHub (created_at, pushed_at, contributions theo năm), không lưu snapshot | GitHub API | Official docs | — | N/A | N/A | **Chưa xác minh được** trong phiên này (chưa fetch docs GraphQL `contributionsCollection(from,to)`) | Thấp | Có | **73** | **B** |
| 6c. GitHub Actions `schedule` làm cron | GitHub docs "Events that trigger workflows" | Official docs | 2026 | N/A | N/A | Interval ngắn nhất 5 phút; có thể bị delay/drop khi tải cao; public repo bị tự tắt sau 60 ngày không hoạt động | Thấp | Có | **72** | **B** |
| 6d. Vercel Cron Jobs (Hobby) | Vercel docs (2026-11-05) | Official docs | 2026 | N/A | N/A | Hobby: tối đa 1 lần/ngày, độ chính xác trong vòng 1 giờ; Cron Jobs là "legacy", sẽ chuyển sang Schedules | Rất thấp | Có (legacy) | **70** | **B** |
| 6e. Postgres (Neon free) ngay từ MVP | Neon pricing | Official docs | 2026 | N/A | N/A | Free: 1 GB/project, 100 CU-hours/project/tháng, suspend sau 5 phút idle, wake "few hundred ms" | TB | Có | **62** | **C** |
| 6f. Queue/background worker (QStash, Vercel Workflows/Queues) | Vercel docs | Official docs | 2026 | N/A | N/A | Function duration Hobby 300 s; `waitUntil` cho việc sau response; Workflow Events Hobby 50 000/tháng | TB–Cao | Có | **55** | **C** |

Breakdown: 6a 12/11/14/13/15/10/5 · 6b 10/9/12/13/15/9/5 · 6c 11/9/14/10/14/9/5 · 6d 11/9/13/9/14/10/4 · 6e 12/10/14/8/9/6/3 · 6f 11/9/13/7/7/5/3.

---

## 3. Verification log

| Paper / Source | Cách xác minh | Kết quả |
|---|---|---|
| Ghemawat et al., HotOS '23 | Semantic Scholar API (DOI) + đọc PDF tác giả `pages.cs.wisc.edu/~rgrandl/papers/ms.pdf` (trang 1–6) | Title, authors, venue, DOI 10.1145/3593856.3595909, Table 2 và số 15×/9× khớp. Code: `github.com/ServiceWeaver` (ghi trong paper). ACM DL trả 403 |
| Blinowski et al., IEEE Access 2022 | S2 API + abstract từ OpenAlex API | Metadata + 4 findings trong abstract khớp. Full text chưa đọc; trang mostwiedzy chặn bot |
| Potvin & Levenberg, CACM 2016 | S2 API + OpenAlex | Metadata khớp. Chưa đọc full text |
| Jaspan et al., ICSE-SEIP 2018 | S2 API + OpenAlex (abstract) | **Lệch tiêu đề**: S2/OpenAlex ghi "…: A Case Study at Google", không phải "a survey of software engineers at Google" như đề bài. S2 ghi năm 2017, OpenAlex/venue là 2018. research.google 404, IEEE Xplore trả trang rỗng |
| Brito et al., Monorepos MLR | Trang arXiv 1810.09477 + S2 | Metadata khớp; venue VEM 2018 theo arXiv |
| Parnas 1972 | S2 API | Metadata khớp; chưa đọc lại full text |
| Cockburn 2005 | Trang `alistair.cockburn.us/hexagonal-architecture` | Title, tác giả, HaT TR 2005.02 khớp |
| Mo et al., TSE | S2 API + OpenAlex abstract | Metadata + findings abstract khớp. Năm: DOI 2019, S2 ghi 2021 (issue) |
| Le et al., ICSA 2018 | S2 API + OpenAlex abstract | Khớp |
| MacCormack & Sturtevant, JSS 2016 | S2 API (metadata) | Abstract và số liệu **Chưa xác minh được** |
| Gao, Bird, Barr, ICSE 2017 | S2 API + kết quả search trỏ tới IEEE Xplore và PDF UCL | Metadata khớp; 15%, 59/58 trên 400 bug lấy qua tóm tắt search, chưa mở PDF |
| Ray et al., FSE 2014 | S2 API | Metadata khớp |
| Berger et al., TOPLAS 2019 | S2 API + OpenAlex abstract | Khớp (11 → 4 ngôn ngữ) |
| Claessen & Hughes, ICFP 2000 | S2 API | Metadata khớp |
| Goldstein et al., ICSE 2024 | S2 API + tóm tắt search (trang UPenn, researchr) | Metadata khớp; "30 interviews" qua tóm tắt, PDF chưa đọc |
| Romano et al., ICSE 2021 | S2 API + arXiv abs + ar5iv full text | Khớp. Lưu ý: text ghi Async Wait 105, bảng cộng ra 106 (45.1%) |
| Luo et al., FSE 2014 | S2 API + OpenAlex abstract | 201 commit / 51 dự án khớp. % từng category **Chưa xác minh được** (PDF timeout) |
| Just et al., FSE 2014 | S2 API + OpenAlex abstract | Khớp |
| Petrović et al., ICSE 2021 | S2 API + ar5iv 2103.07189 | Khớp |
| Petrović & Ivanković, ICSE-SEIP 2018 | S2 API + OpenAlex abstract | Khớp. S2 ghi năm 2017 |
| Hilton et al., ASE 2016; Zhao et al., ASE 2017 | S2 API + OpenAlex abstract | Khớp |
| Memon et al., ICSE-SEIP 2017 | S2 API | Chỉ metadata |
| Wang et al., USENIX ATC 2018 | Trang usenix.org | Title, authors, pages 133–146 khớp. S2 title-match lỗi → citation **Chưa xác minh được**. Không có DOI (USENIX) |
| Shahrad et al., USENIX ATC 2020 | S2 title match | Chỉ metadata; S2 gắn DOI arXiv 10.48550/arXiv.2003.03423 |
| Zahan et al., IEEE S&P 2023 | S2 API + arXiv abs 2208.03412 | Metadata khớp; S2 ghi năm 2022 (arXiv). Số liệu chi tiết chưa đọc |
| Tan, Zhou, Sun, FSE 2020 | S2 API + OpenAlex abstract | Khớp |
| CORE rank | `portal.core.edu.au/conf-ranks` (CORE2023) | ICSE A*, FSE A*, ASE A*, HotOS A, ICFP A, ISSTA A, USENIX ATC A, ICSA A |
| Vercel docs (Edge runtime, Fluid compute, Cron usage, Hobby plan, Remote Caching) | Fetch trực tiếp, có `lastUpdated` 2026-11/12 | Khớp như đã trích |
| Next.js OpenTelemetry guide | Fetch trực tiếp (2026-12-04) | Khớp |
| Turborepo caching + boundaries | Fetch `turborepo.dev` | Khớp; boundaries "experimental" |
| GitHub REST rate limits; Actions `schedule` | Fetch docs.github.com | Khớp |
| Upstash Redis pricing; `@upstash/ratelimit` overview | Fetch upstash.com | Free tier khớp; thuật toán rate limit và số command/lần check không có trên trang overview |
| Neon pricing | Fetch neon.com/pricing | Khớp |
| OWASP API Top 10 2023 | Fetch api-security.owasp.org | Danh sách khớp |
| OpenSSF Scorecard README | Fetch github.com/ossf/scorecard | Danh sách check + risk khớp |
| Playwright visual comparisons; fast-check; Zod JSON Schema; dependency-cruiser | Fetch docs chính thức | Khớp |
| Segment "Goodbye Microservices" | Fetch twilio.com blog | Khớp |
| Shopify "Deconstructing the Monolith" | Fetch shopify.engineering | Khớp |
| Prime Video blog | URL gốc 301 về aboutamazon.com | Chỉ có nguồn thứ cấp (InfoQ) → **Chưa xác minh được từ nguồn gốc** |
| Google Testing Blog (2015, 2016) | Fetch — phần body không trả về | 70/20/10 chỉ thấy qua comment; số liệu flaky 2016 **Chưa xác minh được** |
| DORA | Fetch `dora.dev/capabilities/continuous-integration` | Khớp. Report 2024 và sách Accelerate: chưa đọc |
| Google SRE Book ch.4 | Fetch sre.google | Khớp |

Không tra được: Google Scholar citation; official benchmark/code của hầu hết paper (ghi rõ ở mục References).

---

## 4. Recommended methods + repo mapping (chỉ S/A)

Thứ tự theo tỷ lệ lợi ích/công sức cho MVP 30 ngày.

### R1 — Modular monolith, một deployable (1a, 90, S)

- **Problem:** quyết định "không microservices".
- **Evidence:** HotOS '23 (28 vs 78 cores, 2.66 vs 5.47 ms; co-locate: 9 cores, 0.38 ms); Blinowski 2022 (monolith nhanh hơn trên 1 máy); Segment, Shopify. Ghemawat §8.4: viết single binary trước, hoãn quyết định tách.
- **Áp dụng tại:** `apps/web/app/api/**/route.ts` là backend duy nhất. Không tạo `apps/api`, `apps/worker`.
- **Steps:** (1) mọi logic nghiệp vụ nằm trong package và được Route Handler gọi như function call; (2) không gọi HTTP nội bộ giữa các route; (3) ghi ADR ngắn trong `docs/` nêu điều kiện tách (xem R9).
- **Expected benefit:** không có network hop nội bộ, một pipeline CI/CD. Con số cho GitGalaxy: **Estimated impact** — không có benchmark riêng.
- **Risk/trade-off:** fault isolation kém (Segment); một route nặng có thể ăn hết 4 CPU-hrs Active CPU/tháng của Hobby. Migration risk: không. Operational/cost: $0.
- **Đo:** p50/p95/p99 latency theo route, Active CPU-hrs/tháng trên dashboard Vercel.

### R2 — CI trên mọi PR, trunk-based, dưới ~10 phút (4c, 87, A)

- **Evidence:** DORA (build ≤ ~10 phút, merge hằng ngày, sửa build hỏng trước); Hilton ASE '16; Zhao ASE '17 (lợi ích có sắc thái, không tuyệt đối).
- **Áp dụng tại:** `.github/workflows/ci.yml`.
- **Steps:** một job: `pnpm install --frozen-lockfile` → typecheck → lint → `vitest run` → build; job Playwright smoke riêng chỉ chạy khi `apps/web` thay đổi. Branch protection yêu cầu CI xanh.
- **Expected benefit:** phát hiện regression trước merge. **Estimated impact**: CI 2–4 phút ở quy mô MVP.
- **Risk:** GitHub Actions free cho public repo; flaky E2E làm mất niềm tin → xem R4.
- **Đo:** CI duration p50/p95, tỷ lệ run đỏ trên `main`, thời gian sửa build hỏng.

### R3 — TypeScript strict + schema-first validation tại trust boundary (3a, 85, A)

- **Evidence:** Gao ICSE '17 (~15% bug public bắt được bằng type tĩnh, bảo thủ); Berger TOPLAS '19 nhắc không phóng đại; type tĩnh không kiểm được dữ liệu runtime từ GitHub/Redis → cần validate (OWASP API10:2023).
- **Áp dụng tại:** `packages/galaxy-schema/` là nguồn sự thật duy nhất (Zod schema + `z.infer` cho `Galaxy`, `Planet`, `Moon`, `Connection`). Validate đúng 3 chỗ: (a) `packages/github-sdk/repositories.ts`, `contributions.ts` — sau khi nhận response GitHub, trước khi normalize; (b) nơi đọc cache; (c) input của `apps/web/app/api/**` (username, query param). **Không** validate bên trong `galaxy-engine` (đã tin dữ liệu sau boundary).
- **Steps:** `strict: true` + `noUncheckedIndexedAccess` trong tsconfig gốc; schema GitHub chỉ khai báo field thực sự dùng; export JSON Schema bằng `z.toJSONSchema()` khi CLI/Action cần (hoãn tới lúc đó).
- **Expected benefit:** lỗi shape dữ liệu hiện ở boundary thay vì thành NaN trong shader. Tỷ lệ giảm bug cho repo này: **Estimated impact**.
- **Risk:** Zod nằm trong bundle client nếu import schema ở client → chỉ import type (`import type`) phía client. Valibot nhẹ hơn nhưng chưa xác minh.
- **Đo:** số lỗi validation/ngày (log), số bug "undefined/NaN" lọt production (defect escape).

### R4 — Kim tự tháp test nghiêng về core thuần; E2E chỉ smoke; không pixel-diff WebGL (4b, 84, A)

- **Evidence:** Romano ICSE '21 (45.1% flaky UI do Async Wait, web 52.0%; 18.7% do Environment; 31.1% trường hợp "sửa" bằng cách xoá test); Playwright docs (rendering khác nhau theo OS/hardware/headless).
- **Áp dụng tại:** test đặt cạnh code: `packages/*/src/**/*.test.ts`. `apps/web/e2e/` tối đa 2–3 smoke test. Bỏ thư mục `tests/` ở root.
- **Steps:** (1) engine trả về scene description thuần (JSON) → assert trên dữ liệu, không trên pixel; (2) E2E: mở `/u/<fixture>`, chờ một tín hiệu DOM rõ ràng (ví dụ `data-ready` trên canvas wrapper), assert không có console error; (3) mock GitHub bằng fixture, không gọi mạng thật trong CI; (4) dùng web-first assertion của Playwright, không `waitForTimeout`.
- **Expected benefit:** tránh nhóm nguyên nhân flaky lớn nhất. **Estimated impact** về tỷ lệ flaky.
- **Risk:** bug thuần hình ảnh (shader sai màu) không bị bắt tự động → chấp nhận ở MVP, kiểm tra tay trước release.
- **Đo:** flaky rate = số test pass sau retry / tổng run; thời gian job E2E.

### R5 — Property-based testing cho generator (4a, 84, A)

- **Evidence:** QuickCheck ICFP '00; Goldstein ICSE '24 (giá trị nhất ở code phức tạp; khó nhất là viết property/generator).
- **Áp dụng tại:** `packages/galaxy-engine/generators/*.test.ts`, `algorithms/*.test.ts`.
- **Steps:** chỉ 4–5 property có đòn bẩy cao: (1) determinism — cùng input + seed ⇒ output `toEqual`; (2) mọi toạ độ/bán kính hữu hạn và trong biên; (3) số planet = số repo đầu vào, không trùng id; (4) bất biến hoán vị — đảo thứ tự repo đầu vào không đổi layout (nếu thiết kế yêu cầu); (5) schema round-trip `parse(serialize(x))` bằng `x`. Thêm 2–3 golden fixture (4e) để khoá output giữa các version vì link share phụ thuộc vào đó.
- **Điều kiện tiên quyết:** engine không dùng `Math.random()`/`Date.now()`; nhận PRNG có seed và `now` qua tham số.
- **Expected benefit:** bắt edge case (0 repo, 1 repo, 5 000 repo, stars = 0, tên unicode). **Estimated impact**.
- **Risk:** viết generator dữ liệu tốn công (Goldstein). Giới hạn `numRuns` để CI không chậm.
- **Đo:** số counterexample tìm được; thời gian test engine; (sau MVP) mutation score.

### R6 — Node.js runtime cho mọi Route Handler (5a, 85, A)

- **Evidence:** Vercel docs 2026-12: khuyến nghị chuyển sang Node.js; `runtime = 'edge'` deprecated từ Next.js 16.3; Edge code size Hobby 1 MB; Fluid compute giảm cold start (bytecode cache, pre-warming, concurrency).
- **Áp dụng tại:** `apps/web/app/api/**/route.ts` — **không** export `runtime`. Không viết code phụ thuộc Edge.
- **Steps:** để mặc định; giữ function nhỏ (Octokit + Zod + Upstash client, không import Three ở server); đặt `Cache-Control` để CDN trả lời thay function khi có thể (chi tiết thuộc agent caching).
- **Expected benefit:** tránh migration bắt buộc về sau; Octokit chạy không giới hạn API. Cold start cụ thể: **Estimated impact** — docs không công bố số.
- **Risk:** không còn chạy "gần user" — chấp nhận vì dữ liệu ở GitHub + Upstash một region.
- **Đo:** cold-start p50/p95/p99 = duration của request đầu sau idle, lấy từ log có cờ `cold` (biến module-scope).

### R7 — Functional core / imperative shell cho `@gitgalaxy/engine` (2a, 83, A)

- **Evidence:** Parnas 1972; Mo TSE (Unstable Interface, Crossing gây lỗi nhiều nhất, 19 dự án); Le ICSA '18 (smell ⇒ issue + công bảo trì).
- **Dependency rule:** `galaxy-schema` ← `galaxy-engine` (core) ← adapter. `galaxy-engine` có `dependencies` = chỉ `galaxy-schema`. Cấm: `react`, `three`, `@react-three/*`, `octokit`, `@upstash/*`, `fetch`, `process.env`, `Date.now`, `Math.random`.
- **Vi phạm trong layout dự kiến:** `packages/galaxy-engine/{shaders,renderers}` cần Three.js/WebGL → kéo Three vào core, CLI và GitHub Action sẽ phải cài Three. `physics/` chỉ hợp lệ nếu là toán thuần.
- **Áp dụng tại:** `packages/galaxy-engine/{generators,algorithms}` (+ `physics` nếu thuần) xuất `generateGalaxy(input, seed) → SceneDescription`. Chuyển `shaders/` và `renderers/` vào `apps/web/` (ví dụ `apps/web/src/scene/`); tách thành package renderer riêng khi có consumer thứ hai (embed).
- **Enforce không cần tool mới:** pnpm không hoist dependency chưa khai báo → engine `import 'three'` sẽ fail ngay vì `three` không có trong `package.json` của nó. Thêm một test: đọc `package.json` của engine và assert danh sách `dependencies`. dependency-cruiser (2b, B) chỉ thêm khi có vi phạm thực tế.
- **`github-sdk/cache.ts`:** cache là concern của shell. `github-sdk` nhận một tham số `cache?: { get, set }`; implementation Upstash nằm ở `apps/web`. CLI/Action truyền cache khác hoặc không truyền.
- **Expected benefit:** engine chạy được ở Node, Web Worker, CLI, Action mà không sửa; test engine không cần DOM/WebGL. **Estimated impact**.
- **Risk:** `SceneDescription` chính là "interface" dễ mất ổn định nhất (Mo et al.) → giữ nhỏ, đánh version (R8), chưa publish npm cho tới khi ổn định.
- **Đo:** số dependency runtime của engine (mục tiêu: 1); thời gian test engine; số breaking change của `SceneDescription` mỗi tháng.

### R8 — `schemaVersion` trong cache key, validate khi đọc (3b, 81, A)

- **Evidence:** HotOS '23 C2: 2/3 catastrophic failure trong nghiên cứu được trích là do cross-version interaction; payload cache ghi bởi deploy cũ và đọc bởi deploy mới là đúng trường hợp đó.
- **Áp dụng tại:** `packages/galaxy-schema/` export hằng `SCHEMA_VERSION`; adapter cache ở `apps/web` dùng key `gg:v{SCHEMA_VERSION}:galaxy:{login}`.
- **Steps:** tăng version khi schema đổi không tương thích; đọc cache → `safeParse` → fail thì coi như miss và ghi đè; mọi key đều có TTL nên version cũ tự hết hạn, không cần script migrate.
- **Expected benefit:** deploy không bao giờ crash vì payload cũ. **Estimated impact**.
- **Risk:** bump version làm lạnh toàn bộ cache → tốn quota GitHub (5 000 req/giờ) ngay sau deploy; cần rate limit (R9) để không cạn token.
- **Đo:** tỷ lệ `safeParse` fail khi đọc cache; cache hit rate trước/sau deploy.

### R9 — Bảo vệ token + chống abuse (5b, 82, A)

- **Evidence:** OWASP API Top 10 2023 (API4, API7, API8, API10); giới hạn cứng GitHub 5 000 req/giờ/PAT, 100 concurrent, 2 000 points/phút GraphQL; Upstash free 500K command/tháng.
- **Áp dụng tại:** `apps/web/app/api/**/route.ts`, `packages/github-sdk/client.ts`.
- **Steps:**
  1. Token chỉ ở server env (`GITHUB_TOKEN`), không có prefix `NEXT_PUBLIC_`; fine-grained PAT chỉ quyền đọc public; `github-sdk/client.ts` nhận token qua tham số, không tự đọc env.
  2. Validate username bằng schema trước mọi lời gọi (API7/API10): chỉ ký tự chữ-số và gạch nối, độ dài tối đa theo quy tắc GitHub — quy tắc chính xác **Chưa xác minh được** trong phiên này, cần đối chiếu docs GitHub.
  3. Rate limit theo IP bằng `@upstash/ratelimit` chỉ trên đường cache-miss (đường cache-hit không tốn command rate limit).
  4. Giới hạn fan-out: trần số repo/số page mỗi user; không nhận URL tuỳ ý từ client.
  5. Đọc header rate limit của GitHub; khi quota còn thấp thì trả dữ liệu cache cũ thay vì gọi tiếp.
  6. Không log token/header Authorization; bật secret scanning + Dependabot của GitHub.
- **Expected benefit:** một người spam username ngẫu nhiên không đốt hết quota chung. **Estimated impact**.
- **Risk/cost:** mỗi lần check rate limit tốn command Redis (số command/lần **Chưa xác minh được**) → ngân sách 500K/tháng là ràng buộc thật; cần đo.
- **Đo:** GitHub quota còn lại (min theo giờ), số 429 trả ra, Redis command/ngày so với 500K/tháng, error rate.

### R10 — Monorepo pnpm workspace (1b, 81, A) và Redis-only (6a, 80, A)

- **Monorepo:** Jaspan ICSE-SEIP '18 + Potvin CACM '16 ủng hộ visibility và dependency management tập trung; nhược điểm của monorepo (access control, toolchain riêng) không áp dụng cho solo dev. Áp dụng: `pnpm-workspace.yaml`, `workspace:*`. Đo: thời gian `pnpm install`, số PR chạm nhiều package.
- **Redis-only:** `/api/explore` = một sorted set (score = thời điểm xem hoặc stars) + payload đã cache; Time Machine thử phương án 6b trước (suy từ lịch sử GitHub, không lưu snapshot). Đo: dung lượng Redis so với 250 MB, command/tháng so với 500K.
- **Điều kiện kích hoạt Postgres (6e):** cần ít nhất một trong: (a) query nhiều chiều trên gallery (lọc ngôn ngữ + sắp xếp + phân trang + search); (b) tài khoản người dùng/dữ liệu do user tạo cần bền vững; (c) dữ liệu vượt ~250 MB; (d) snapshot lịch sử mà GitHub không tái tạo được và mất là không lấy lại được. Khi đó Neon free (1 GB/project, suspend sau 5 phút, wake vài trăm ms) là đủ.
- **Điều kiện kích hoạt queue/background job (6f):** một lần fetch user vượt giới hạn duration 300 s, hoặc cần precompute hàng loạt. Trước đó: `waitUntil` cho việc sau response; refresh định kỳ bằng GitHub Actions `schedule` (≥5 phút, có thể trễ, tự tắt sau 60 ngày repo không hoạt động) hoặc Vercel Cron Hobby (1 lần/ngày, lệch tới 1 giờ, đang là legacy).

### Phần over-engineered so với MVP (đề xuất cắt/hoãn)

Bằng chứng trực tiếp cho các mục này mỏng hơn các mục trên; chủ yếu suy ra từ Parnas (module nên che một quyết định dễ thay đổi), Mo et al. (interface không ổn định là nguồn lỗi lớn nhất) và ràng buộc free tier. Coi là **Estimated impact**.

| Thành phần dự kiến | Đề xuất | Lý do |
|---|---|---|
| `packages/ui/` | Cắt; đặt component trong `apps/web` | Chỉ có 1 consumer. Tách khi có app thứ hai (embed) |
| `packages/galaxy-engine/{shaders,renderers}` | Chuyển vào `apps/web` | Vi phạm dependency rule của R7 |
| `packages/github-sdk/cache.ts` | Thành tham số inject; implementation ở `apps/web` | Tránh gắn SDK với Upstash |
| `docker-compose.yml` | Cắt | Upstash dùng HTTP, không có service local nào cần chạy; dev local dùng `Map` in-memory làm cache adapter |
| PostgreSQL | Hoãn, theo điều kiện ở R10 | 6e điểm C ở MVP |
| `tests/` ở root | Cắt; test cạnh code, E2E trong `apps/web/e2e` | R4 |
| Turborepo | Hoãn (1c, B) | 3 package + 1 app: `pnpm -r` và `pnpm --filter` là đủ; docs Turborepo tự nói cache có thể chậm hơn với task nhanh. Thêm khi CI > ~5 phút (ngưỡng là **Estimated**) |
| `turbo boundaries` | Không dùng | Experimental |
| Edge runtime | Không dùng | Deprecated trong Next.js 16.3 |
| OpenTelemetry tracing | Hoãn (5d, B) | Hobby không có Drains, log giữ 1 giờ → trace không có nơi nhận miễn phí đã xác minh |
| Mutation testing | Hoãn sau MVP (4d, B) | Bằng chứng mạnh nhưng chi phí chạy cao; khi làm thì chỉ chạy trên `galaxy-engine`, theo lịch |
| OpenSSF Scorecard, good-first-issue | Sau khi public (5e, B) | Tan FSE '20: gần một nửa GFI không do newcomer giải quyết → GFI cần mô tả rõ, scope nhỏ, có người hỗ trợ |
| CLI, GitHub Action, embed | Sau MVP | R7 giữ cho việc này rẻ về sau |

Layout MVP đề xuất: `apps/web/`, `packages/galaxy-schema/`, `packages/galaxy-engine/`, `packages/github-sdk/`, `docs/`, `examples/` (tuỳ chọn).

Việc B-tier vẫn nên làm ở mức tối thiểu vì gần như miễn phí: một dòng JSON log mỗi request (`route`, `status`, `durationMs`, `cacheHit`, `cold`, `ghRemaining`) và `/api/health` trả version + trạng thái Redis.

---

## 5. Measurement plan

| Metric | Cách đo | Baseline | Mục tiêu (**Estimated**, chưa có dữ liệu) |
|---|---|---|---|
| CI duration p50/p95 | GitHub Actions run duration | Đo ở tuần 1 | p95 < 10 phút (ngưỡng DORA) |
| Build cache hit rate | Chỉ khi bật Turborepo: tỷ lệ task cached / tổng; "Time Saved" trên dashboard Vercel Remote Cache | N/A ở MVP | Quyết định giữ/bỏ Turborepo dựa trên số đo |
| Defect escape | Issue gắn nhãn `bug` phát hiện sau deploy / tổng bug | 0 | Theo dõi xu hướng, không đặt ngưỡng |
| Flaky rate | Playwright: test pass sau retry / tổng run | 0 | < 1% run |
| Mutation score (sau MVP) | StrykerJS trên `galaxy-engine` | Đo lần đầu | Theo dõi xu hướng |
| Property test | Số counterexample, thời gian chạy | — | Engine test < 30 s |
| Cold start p50/p95/p99 | Log `durationMs` với `cold=true` | Đo tuần đầu production | Ghi nhận, chưa đặt SLO |
| Latency p50/p95/p99 theo route | Log JSON; tách cache hit / miss | Đo tuần đầu | SLO đề xuất: p95 cache-hit < 300 ms, p95 cache-miss < 5 s |
| Availability / error rate | 5xx / tổng request | — | SLO đề xuất 99% tháng (không đặt cao hơn free tier cho phép) |
| GitHub quota | `x-ratelimit-remaining` min theo giờ | — | Không bao giờ về 0 |
| Redis usage | Dashboard Upstash: command/tháng, MB | — | < 500K command, < 250 MB |
| Vercel usage | Active CPU-hrs, invocations | — | < 4 CPU-hrs, < 1M invocation |
| Engine purity | `dependencies` của `galaxy-engine` | — | Chỉ `galaxy-schema` |
| Cache schema mismatch | Tỷ lệ `safeParse` fail khi đọc cache | — | ~0 ngoài thời điểm bump version |

Hạn chế: log runtime Hobby chỉ giữ 1 giờ → percentile dài hạn cần tự cộng dồn (ví dụ counter trong Redis) và việc đó tốn command; cân nhắc sampling.

Benchmark A/B cho quyết định còn mở:
- Turborepo: CI không Turborepo vs có Turborepo + Remote Cache, 20 PR liên tiếp, so p50/p95.
- Rate limit: số command Redis cho mỗi request cache-miss có và không có `@upstash/ratelimit`.
- Time Machine: 6b (suy từ GitHub) vs snapshot lưu Redis — số request GitHub và MB lưu trữ cho mỗi user.

---

## 6. References

Citations = Semantic Scholar, 2026-12-22. "Official GitHub" và "Benchmark" chỉ ghi khi thấy trong nguồn đã đọc.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Towards Modern Development of Cloud Applications | S. Ghemawat, R. Grandl, S. Petrovic, M. Whittaker, P. Patel, I. Posva, A. Vahdat | 2023 | HotOS '23 | A | 27 | 10.1145/3593856.3595909 | https://doi.org/10.1145/3593856.3595909 | github.com/ServiceWeaver | App 11 microservices (ref [41] trong bài), Locust, 10 000 QPS | Logical monolith + runtime phân phối + atomic deploy |
| 2 | Monolithic vs. Microservice Architecture: A Performance and Scalability Evaluation | G. Blinowski, A. Ojdowska, A. Przybyłek | 2022 | IEEE Access | N/A | 257 | 10.1109/ACCESS.2022.3152803 | https://doi.org/10.1109/ACCESS.2022.3152803 | Chưa xác minh được | Reference web app, 4 phiên bản (Java/.NET), local + Azure | Monolith nhanh hơn trên 1 máy; vertical scaling rẻ hơn |
| 3 | Why Google stores billions of lines of code in a single repository | R. Potvin, J. Levenberg | 2016 | CACM | N/A | 199 | 10.1145/2854146 | https://doi.org/10.1145/2854146 | N/A | N/A | Mô tả monorepo ở Google |
| 4 | Advantages and Disadvantages of a Monolithic Repository: A Case Study at Google | C. Jaspan, M. Jorde, A. Knight, C. Sadowski, E. K. Smith, C. Winter, E. Murphy-Hill | 2018 | ICSE-SEIP '18 | A* (ICSE) | 33 | 10.1145/3183519.3183550 | https://doi.org/10.1145/3183519.3183550 | N/A | Survey + developer tool logs | Trade-off monorepo vs multi-repo |
| 5 | Monorepos: A Multivocal Literature Review | G. Brito, R. Terra, M. T. Valente | 2018 | VEM workshop / arXiv | Chưa xác minh được | 9 | 10.48550/arXiv.1810.09477 | https://arxiv.org/abs/1810.09477 | N/A | N/A | Tổng hợp lợi ích/thách thức monorepo |
| 6 | On the criteria to be used in decomposing systems into modules | D. L. Parnas | 1972 | CACM | N/A | 5221 | 10.1145/361598.361623 | https://doi.org/10.1145/361598.361623 | N/A | N/A | Information hiding |
| 7 | Hexagonal (Ports & Adapters) Architecture | A. Cockburn | 2005 | HaT Technical Report 2005.02 | N/A | Chưa xác minh được | N/A | https://alistair.cockburn.us/hexagonal-architecture | N/A | N/A | Ports & adapters |
| 8 | Architecture Anti-Patterns: Automatically Detectable Violations of Design Principles | R. Mo, Y. Cai, R. Kazman, L. Xiao, Q. Feng | 2019 | IEEE TSE | N/A | 77 | 10.1109/TSE.2019.2910856 | https://doi.org/10.1109/TSE.2019.2910856 | Chưa xác minh được | 19 dự án lớn | Anti-pattern kiến trúc ⇒ bug/change-proneness |
| 9 | An Empirical Study of Architectural Decay in Open-Source Software | D. M. Le, D. Link, A. Shahbazian, N. Medvidović | 2018 | ICSA '18 | A | 98 | 10.1109/ICSA.2018.00027 | https://doi.org/10.1109/ICSA.2018.00027 | Chưa xác minh được | 421 version / 8 hệ thống | Smell ⇒ issue + công bảo trì |
| 10 | Technical debt and system architecture: The impact of coupling on defect-related activity | A. MacCormack, D. J. Sturtevant | 2016 | Journal of Systems and Software | N/A | 50 | 10.1016/j.jss.2016.06.007 | https://doi.org/10.1016/j.jss.2016.06.007 | N/A | Chưa xác minh được | Chưa xác minh được (chỉ có metadata) |
| 11 | To Type or Not to Type: Quantifying Detectable Bugs in JavaScript | Z. Gao, C. Bird, E. T. Barr | 2017 | ICSE '17 | A* | 101 | 10.1109/ICSE.2017.75 | https://doi.org/10.1109/ICSE.2017.75 | Chưa xác minh được | 400 public bug | ~15% bug bắt được bởi Flow/TypeScript |
| 12 | A large scale study of programming languages and code quality in GitHub | B. Ray, D. Posnett, V. Filkov, P. Devanbu | 2014 | FSE '14 | A* | 535 | 10.1145/2635868.2635922 | https://doi.org/10.1145/2635868.2635922 | Chưa xác minh được | 729 dự án GitHub (theo [13]) | Liên hệ ngôn ngữ–defect (bị phản bác một phần) |
| 13 | On the Impact of Programming Languages on Code Quality: A Reproduction Study | E. D. Berger, C. Hollenbeck, P. Maj, O. Vitek, J. Vitek | 2019 | ACM TOPLAS | N/A | 77 | 10.1145/3340571 | https://doi.org/10.1145/3340571 | Chưa xác minh được | Dữ liệu của [12] | 11 → 4 ngôn ngữ, effect size rất nhỏ |
| 14 | QuickCheck: a lightweight tool for random testing of Haskell programs | K. Claessen, J. Hughes | 2000 | ICFP '00 | A | 1637 | 10.1145/351240.351266 | https://doi.org/10.1145/351240.351266 | N/A | N/A | Property-based testing |
| 15 | Property-Based Testing in Practice | H. Goldstein, J. W. Cutler, D. Dickstein, B. C. Pierce, A. Head | 2024 | ICSE '24 | A* | 66 | 10.1145/3597503.3639581 | https://doi.org/10.1145/3597503.3639581 | N/A | 30 phỏng vấn (Jane Street) | PBT trong thực tế: lợi ích và rào cản |
| 16 | An Empirical Analysis of UI-Based Flaky Tests | A. Romano, Z. Song, S. Grandhi, W. Yang, W. Wang | 2021 | ICSE '21 | A* | 66 | 10.1109/ICSE43902.2021.00141 | https://arxiv.org/abs/2103.02669 | Chưa xác minh được | 235 flaky test / 62 dự án | Nguyên nhân và cách sửa flaky UI test |
| 17 | An empirical analysis of flaky tests | Q. Luo, F. Hariri, L. Eloussi, D. Marinov | 2014 | FSE '14 | A* | 578 | 10.1145/2635868.2635920 | https://doi.org/10.1145/2635868.2635920 | N/A | 201 commit / 51 dự án | Phân loại nguyên nhân flaky |
| 18 | Are mutants a valid substitute for real faults in software testing? | R. Just, D. Jalali, L. Inozemtseva, M. D. Ernst, R. Holmes, G. Fraser | 2014 | FSE '14 | A* | 748 | 10.1145/2635868.2635929 | https://doi.org/10.1145/2635868.2635929 | Chưa xác minh được | 357 real fault / 5 app | Mutant score tương quan real fault detection |
| 19 | Does Mutation Testing Improve Testing Practices? | G. Petrović, M. Ivanković, G. Fraser, R. Just | 2021 | ICSE '21 | A* | 80 | 10.1109/ICSE43902.2021.00087 | https://arxiv.org/abs/2103.07189 | N/A | 14.7M mutant, 1 502 bug (Google) | 70% bug coupled với mutant |
| 20 | State of Mutation Testing at Google | G. Petrović, M. Ivanković | 2018 | ICSE-SEIP '18 | A* (ICSE) | 131 | 10.1145/3183519.3183521 | https://doi.org/10.1145/3183519.3183521 | N/A | Triển khai tại Google | Mutation testing diff-based trong code review |
| 21 | Usage, costs, and benefits of continuous integration in open-source projects | M. Hilton, T. Tunnell, K. Huang, D. Marinov, D. Dig | 2016 | ASE '16 | A* | 441 | 10.1145/2970276.2970358 | https://doi.org/10.1145/2970276.2970358 | Chưa xác minh được | 34 544 dự án, 1 529 291 build | CI giúp release thường xuyên hơn |
| 22 | The impact of continuous integration on other software development practices: A large-scale empirical study | Y. Zhao, A. Serebrenik, Y. Zhou, V. Filkov, B. Vasilescu | 2017 | ASE '17 | A* | 205 | 10.1109/ASE.2017.8115619 | https://doi.org/10.1109/ASE.2017.8115619 | Chưa xác minh được | Hàng trăm dự án GitHub dùng Travis CI | Tác động CI có sắc thái |
| 23 | Taming Google-Scale Continuous Testing | A. Memon, Z. Gao, B. Nguyen, S. Dhanda, E. Nickell, R. Siemborski, J. Micco | 2017 | ICSE-SEIP '17 | A* (ICSE) | 265 | 10.1109/ICSE-SEIP.2017.16 | https://doi.org/10.1109/ICSE-SEIP.2017.16 | N/A | Chưa xác minh được | Chưa xác minh được (chỉ metadata) |
| 24 | Peeking Behind the Curtains of Serverless Platforms | L. Wang, M. Li, Y. Zhang, T. Ristenpart, M. Swift | 2018 | USENIX ATC '18 | A | Chưa xác minh được | N/A | https://www.usenix.org/conference/atc18/presentation/wang-liang | Chưa xác minh được | >50 000 function instance (AWS, Azure, GCF) | Đo cold start, scalability, isolation |
| 25 | Serverless in the Wild: Characterizing and Optimizing the Serverless Workload at a Large Cloud Provider | M. Shahrad et al. | 2020 | USENIX ATC '20 | A | 1074 | 10.48550/arXiv.2003.03423 (arXiv) | https://arxiv.org/abs/2003.03423 | Chưa xác minh được | Chưa xác minh được | Chưa xác minh được (chỉ metadata) |
| 26 | OpenSSF Scorecard: On the Path Toward Ecosystem-Wide Automated Security Metrics | N. Zahan, P. Kanakiya, B. Hambleton, S. Shohan, L. Williams | 2023 | IEEE Security & Privacy 21(6) | N/A | 46 | 10.1109/MSEC.2023.3279773 | https://arxiv.org/abs/2208.03412 | github.com/ossf/scorecard (tool) | npm + PyPI | Đánh giá Scorecard trên 2 ecosystem |
| 27 | A first look at good first issues on GitHub | X. Tan, M. Zhou, Z. Sun | 2020 | ESEC/FSE '20 | A* | 74 | 10.1145/3368089.3409746 | https://doi.org/10.1145/3368089.3409746 | Chưa xác minh được | 9 368 GFI / 816 dự án | Hiệu quả và vấn đề của GFI |

Nguồn không phải paper (đã fetch 2026-12-22):
- Segment/Twilio — Goodbye Microservices: https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices
- Shopify — Deconstructing the Monolith: https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity
- Prime Video (nguồn thứ cấp): https://www.infoq.com/news/2023/05/prime-ec2-ecs-saves-costs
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

### Danh sách chưa xác minh (tổng hợp)

1. Prime Video blog gốc (chỉ có InfoQ).
2. Tiêu đề Jaspan et al.: nguồn index ghi "A Case Study at Google", khác tiêu đề trong đề bài.
3. Tỷ lệ % category trong Luo et al.; số liệu của MacCormack & Sturtevant, Wang et al., Shahrad et al., Memon et al., Zahan et al. (full text).
4. Tỷ lệ 70/20/10 và số liệu flaky của Google Testing Blog; benchmark DORA 2024; sách Accelerate.
5. Citation của Wang et al., Cockburn, SRE Book; toàn bộ Google Scholar.
6. Docs Valibot, StrykerJS, GitHub GraphQL `contributionsCollection`, quy tắc username GitHub, số command Redis mỗi lần `@upstash/ratelimit` check, flag summary của Turborepo.
7. Mọi con số "Estimated impact" — chưa có benchmark trên repo vì repo còn trống.
