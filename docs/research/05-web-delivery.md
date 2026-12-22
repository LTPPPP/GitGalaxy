# 05 — Web delivery, loading và front-end runtime architecture (`apps/web`)

> Phạm vi: hiệu năng tải trang, nơi tính toán galaxy, kiến trúc state/data-fetching, OG image, progressive enhancement + accessibility, observability phía client.
> Ngày research: 2026-12-22. Repo đang trống (greenfield) nên mọi "file" bên dưới là file **dự kiến**.
> Quy ước: số liệu nào không lấy trực tiếp từ nguồn đều ghi **"Estimated impact"**. Field nào không kiểm chứng được ghi **"Chưa xác minh được"**.
> Điểm số (0–100) là đánh giá của người viết theo rubric được giao, không phải số đo.

## 0. Tóm tắt điều hành

Không có phương pháp nào đạt tier S: không tìm thấy thí nghiệm có đối chứng, peer-reviewed, đo trực tiếp trên stack Next.js + R3F. Các phương pháp tier A dựa trên tài liệu chính thức + bằng chứng gián tiếp từ paper.

| # | Phương pháp (tier A) | Điểm | Vấn đề |
|---|---|---|---|
| 1 | CDN cache cho galaxy JSON (`s-maxage` + `stale-while-revalidate`) + Brotli | 89 | 1, 2 |
| 2 | Static shell (Server Components / Cache Components) + lazy-load canvas bằng `next/dynamic` | 85 | 1 |
| 3 | "DOM mirror": danh sách repo dạng HTML ngữ nghĩa, render trên server — vừa là LCP, vừa là bản thay thế cho screen reader, vừa là fallback | 84 | 1, 5 |
| 4 | Transient state: không `setState` trong `useFrame`, dùng ref + `store.getState()` | 83 | 3 |
| 5 | OG image bằng `next/og` (`ImageResponse`) + CDN cache | 83 | 4 |
| 6 | `prefers-reduced-motion` + nút Pause | 82 | 5 |
| 7 | Server chuẩn hoá dữ liệu, layout là hàm thuần có seed chạy ở client | 81 | 2 |
| 8 | RUM: `useReportWebVitals` + frame-time sampling | 80 | 6 |

Những thứ **không** nên làm trong MVP 30 ngày: Web Worker cho layout, binary payload, streaming NDJSON, headless Chromium cho OG, `@react-three/a11y`, visual regression pixel-diff cho WebGL. Lý do ở mục 2.

Một điều cần sửa trong KPI: "cached galaxy load < 1 s" chưa nói rõ đo cái gì. Đề xuất định nghĩa lại ở mục 5.1.

---

## 1. Problems

### P1 — Load time: bundle 3D nặng so với mục tiêu < 1 s
- Kích thước đo được (bundlejs.com API, gzip, bundle toàn bộ export, 2026-12-22): `three@0.188.0` 195 kB (760 kB raw); `@react-three/fiber@9.8.2` 259 kB (960 kB raw — thành phần dependency được bundle kèm: Chưa xác minh được); `gsap@3.15.1` 28 kB; `zustand@5.1.1` 3.67 kB; `@tanstack/react-query@5.108.9` 17.2 kB; `web-vitals@6.2.3` 3.31 kB. `@react-three/drei`: bundlejs trả lỗi, Chưa xác minh được.
- So sánh: Web Almanac 2025 — median JavaScript mỗi trang 708 KB desktop / 646 KB mobile; p90 khoảng 2 MB. Lab TBT median 1,916 ms trên mobile so với 92 ms desktop. Tức là riêng three + R3F đã chiếm phần lớn "ngân sách median" của web.
- WProf (NSDI 2013): computation chiếm tới 35% critical path của page load; JavaScript đồng bộ chặn HTML parsing.

### P2 — Tính galaxy ở đâu, payload dạng gì
- Giới hạn Vercel đã kiểm chứng: response của Function tối đa 4.5 MB (trừ streamed response); CDN chỉ cache response ≤ 10 MB; Hobby có 4 CPU-hrs Active CPU, 1,000,000 invocations, 100 GB Fast Data Transfer mỗi tháng.
- Quyết định: normalize ở server hay client; layout chạy main thread hay Worker; JSON hay binary.

### P3 — State giữa React UI và render loop
- React re-render mỗi frame sẽ giết 60 FPS. R3F docs nói thẳng: không `setState` trong `useFrame`.

### P4 — OG image với $0
- Cần ảnh 1200x630 cho `/api/og/:username`, không có ngân sách cho headless browser.

### P5 — Progressive enhancement + accessibility
- MDN: nội dung `<canvas>` không được expose cho accessibility tools. WCAG 2.2 (W3C Recommendation, 12/12/2024) yêu cầu 1.1.1 (text alternative, A), 2.1.1 (keyboard, A), 2.2.2 (pause/stop/hide cho chuyển động tự động > 5 s, A).
- Chrome đã bỏ automatic SwiftShader fallback (deprecation bắt đầu từ Chrome 130; ước tính ~2.7% WebGL context dùng SwiftShader — theo thread blink-dev, **chỉ đọc qua kết quả search, chưa mở trang gốc**). Hệ quả: một phần người dùng sẽ không tạo được WebGL context, fallback là bắt buộc.

### P6 — Observability + regression testing phía client
- Cần đo CWV + FPS thật; cần chặn regression bundle size. Lighthouse trên CI miễn phí dao động lớn (chính Lighthouse docs nói vậy).

---

## 2. Candidate methods

Cột Citations: Semantic Scholar API, truy vấn 2026-12-22. Cột CORE: portal.core.edu.au, nguồn CORE2023, truy vấn 2026-12-22. "N/A" = nguồn không phải paper.

### P1 — Load time

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 CDN cache `s-maxage` + SWR cho JSON, asset immutable, Brotli | Vercel CDN Cache docs; Vercel Compression docs; Alakuijala et al., "Brotli" | Docs; ACM TOIS | 2026; 2018 | N/A (journal) | 93 | Vercel docs: Brotli nhỏ hơn gzip 14% (JS), 21% (HTML), 17% (CSS). Cache HIT bỏ qua function hoàn toàn | Thấp | Có | **89** | A |
| 1.2 Static shell + `next/dynamic` (`ssr:false`) cho canvas | Next.js docs "Lazy Loading", "Caching" (16.5); web.dev code-splitting; WProf | Docs; NSDI | 2026; 2013 | NSDI: "National: USA" | WProf: Chưa xác minh được | Không có số đo trực tiếp. WProf: computation tới 35% critical path | Thấp | Có | **85** | A |
| 1.3 Preload chunk canvas theo intent (hover/focus, `requestIdleCallback`) | Next.js docs "Preloading before interaction" | Docs | 2026 | N/A | N/A | Không có số | Thấp | Có | 70 | B |
| 1.4 Cắt bundle three.js (named import, bỏ GSAP, tránh barrel của drei) | bundlejs (đo); three.js forum (không phải nguồn chính thức) | N/A | 2026 | N/A | N/A | Bỏ GSAP: tiết kiệm tối đa 28 kB gzip (đo). Tree-shake three: forum báo 773→590 kB minified với plugin bên thứ ba, không phải số chính thức | Trung bình | Một phần | 66 | C |
| 1.5 Dependency-aware load scheduler | Polaris; Vroom | NSDI; SIGCOMM | 2016; 2017 | "National: USA"; A* | Polaris: Chưa xác minh được; Vroom: 62 | Polaris: PLT giảm 34% median, 59% p95 | Rất cao (cần sửa server/client loader) | Không | 57 | C |

Nhận xét: 1.5 có bằng chứng khoa học mạnh nhất nhưng không tương thích với Vercel + Next.js và solo dev. Next.js đã tự làm phần "biết trước dependency" qua route-level code splitting và prefetch.

### P2 — Nơi tính toán + payload

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 2.1 Server normalize + cache; layout là hàm thuần có seed trong `packages/galaxy-engine`, chạy ở client (và ở server cho OG) | Next.js Caching docs (`use cache`, ISR, App Shell); Vercel Functions Limits | Docs | 2026 | N/A | N/A | Không có số. Giới hạn: response 4.5 MB, CDN cache 10 MB | Thấp | Có | **81** | A |
| 2.2 Web Worker + transferable typed arrays | web.dev "off-main-thread" (Surma); MDN Transferable objects | Docs | n/a | N/A | N/A | PROXX: bản không OMT đơ UI 6 s trên feature phone; bản OMT mất 12 s nhưng phản hồi liên tục. ArrayBuffer transfer là zero-copy (MDN) | Trung bình | Có | 63 | C |
| 2.3 Binary payload (typed arrays / MessagePack / Protobuf) | Viotti & Kinderkhedia, "A Survey of JSON-compatible Binary Serialization Specifications" | arXiv preprint | 2022 | N/A | Chưa xác minh được | Abstract không có số headline; Chưa xác minh được | Cao | Có | 46 | C |
| 2.4 Streaming / progressive (NDJSON, nested Suspense) | Vercel docs (streamed response không bị giới hạn 4.5 MB); R3F "Scaling performance" (nested loading) | Docs | 2026 | N/A | N/A | Không có số | Cao | Có | 52 | C |

Nhận xét:
- web.dev nói rõ mục tiêu của Worker là "reducing risk" chứ không phải nhanh hơn, và nếu JSON stringified < 10 KB thì copy không đáng kể. Layout 1,000 hành tinh là O(n) số học — **Estimated impact**: dưới 1 frame trên desktop. Chỉ chuyển sang Worker khi đo thấy long task > 50 ms (ngưỡng theo web.dev "Optimize long tasks") ở CPU throttle 4x.
- Payload: **Estimated** ~100–200 byte JSON mỗi repo → 1,000 repo ≈ 100–200 KB raw, sau Brotli còn vài chục KB. Vercel tự nén `application/json`; `application/octet-stream` **không** nằm trong danh sách MIME được nén mà docs liệt kê (danh sách "not exhaustive"). Binary có thể bị gửi không nén → có khả năng tệ hơn JSON. Đây là lý do chính loại 2.3.
- Nếu cần gọn hơn: JSON dạng cột (struct-of-arrays: `{ names: [...], stars: [...], lang: [...] }`) — vẫn là JSON, vẫn được nén, và map thẳng vào `Float32Array` cho `InstancedMesh`.

### P3 — State + data fetching

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 3.1 Transient updates: mutate ref trong `useFrame`, đọc store bằng `getState()` / `subscribe` | R3F docs "Performance pitfalls"; Zustand README "Transient updates" | Docs | 2026 | N/A | N/A | Không có số đo; là hướng dẫn chính thức | Thấp | Có | **83** | A |
| 3.2 `PerformanceMonitor` + adaptive DPR | R3F docs "Scaling performance" | Docs | 2026 | N/A | N/A | Không có số | Thấp | Có | 73 | B |
| 3.3 TanStack Query cho fetch do client khởi tạo (compare, explore) | TanStack Query docs "Important defaults" | Docs | 2026 | N/A | N/A | Không có số | Thấp | Có | 71 | B |
| 3.4 `frameloop="demand"` + `invalidate()` | R3F docs "Scaling performance" | Docs | 2026 | N/A | N/A | Không có số (docs: tiết kiệm pin) | Trung bình | Có | 66 | C |

Số duy nhất tìm thấy trong R3F docs: benchmark 510 `TextGeometry` trên Apple M1 — three.js khoảng 20 fps khi phân tán bằng `startTransition` so với 5 fps khi tạo cùng lúc; đây là về concurrency, không phải về transient updates.

Lưu ý TanStack Query: mặc định dữ liệu cache bị coi là stale ngay, refetch khi mount / focus / reconnect, `gcTime` 5 phút, retry 3 lần. Phải đặt `staleTime` nếu không sẽ refetch galaxy mỗi lần focus cửa sổ. Với trang `/galaxy/[username]`, dữ liệu đi qua Server Component nên **không cần** TanStack Query cho lần tải đầu.

3.4 dùng cho chế độ reduced-motion (mục 5), không dùng mặc định vì galaxy có quỹ đạo chuyển động liên tục.

### P4 — OG image

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 4.1 `next/og` `ImageResponse` (Satori + Resvg) + CDN cache | Next.js docs `ImageResponse`, `opengraph-image`; Vercel OG docs; Vercel blog (10/10/2022) | Docs / vendor blog | 2026; 2022 | N/A | N/A | Vercel tự báo cáo: P99 TTFB 4.96 s → 0.99 s, P90 4 s → 0.75 s so với bản Chromium cũ; 500 KB so với 50 MB; trung bình 800 ms trên 100,000+ ảnh | Thấp | Có | **83** | A |
| 4.2 Headless Chromium screenshot (`puppeteer-core` + `@sparticuz/chromium`) | Vercel Functions Limits docs | Docs | 2026 | N/A | N/A | Âm: cold boot ~4 s (Vercel blog); cần ≥ 1,600 MB RAM; bundle sát giới hạn 250 MB | Cao | Một phần | 47 | C |
| 4.3 Client capture `canvas.toBlob` + upload Vercel Blob | MDN `getContext` (`preserveDrawingBuffer`); Vercel Blob pricing | Docs | 2026 | N/A | N/A | Không có số. Hobby: 1 GB, 2,000 advanced operations (upload) / tháng | Cao | Một phần | 49 | C |

Nhận xét:
- Số liệu 4.1 là vendor tự báo cáo, so với bản cũ của chính họ, không phải benchmark có đối chứng.
- 4.2: Hobby chỉ có 4 CPU-hrs/tháng, và headless Chrome không còn tự fallback sang SwiftShader cho WebGL.
- 4.3: mở một trust boundary (ai cũng upload được ảnh bất kỳ để phục vụ dưới domain của bạn) và trần 2,000 upload/tháng. Vượt giới hạn Blob trên Hobby thì mất quyền dùng Blob 30 ngày.
- Tính năng "Download PNG" làm thuần ở client (không upload) thì $0 và không có rủi ro trên — nên làm, nhưng nó không thay thế OG image.

### P5 — Progressive enhancement + accessibility

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 5.1 DOM mirror: danh sách/bảng repo HTML ngữ nghĩa, có cấu trúc + điều hướng + mô tả | WCAG 2.2 SC 1.1.1, 2.1.1; MDN `<canvas>`; Zong et al.; Lundgard & Satyanarayan; Kim et al.; Elavsky et al. (Chartability) | W3C Rec; CGF (EuroVis); IEEE TVCG (VIS) | 2024; 2022; 2022; 2021; 2022 | EuroVis: B; IEEE VIS: A | 128; Chưa xác minh được; 162; 89 | Zong: nghiên cứu với 13 người dùng mù/thị lực kém — thiết kế có cấu trúc giúp hình dung dữ liệu theo không gian, chọn lọc mức chi tiết. Lundgard: 30 người mù + 90 người sáng mắt xếp hạng nội dung hữu ích khác nhau đáng kể | Thấp | Có | **84** | A |
| 5.2 `prefers-reduced-motion` + nút Pause | WCAG 2.2 SC 2.2.2 (A), 2.3.3 (AAA); MDN | W3C Rec; Docs | 2024 | N/A | N/A | Không có số. MDN: baseline từ 01/2020; chuyển động scale/pan có thể kích hoạt rối loạn tiền đình | Thấp | Có | **82** | A |
| 5.3 Phát hiện WebGL + fallback 2D bằng SVG dùng chung với OG | R3F Canvas docs (`fallback` prop, error boundary); MDN `getContext` (`failIfMajorPerformanceCaveat`), WebGL best practices (`webglcontextlost`) | Docs | 2026 | N/A | N/A | Không có số | Trung bình | Có | 72 | B |
| 5.4 `@react-three/a11y` | GitHub pmndrs/react-three-a11y | N/A | n/a | N/A | N/A | Không có số. 633 stars; phiên bản, ngày commit cuối, tương thích R3F v9: Chưa xác minh được | Trung bình | Chưa rõ | 46 | C |

Nhận xét:
- 5.3 chỉ đạt B nên theo quy tắc không thuộc nhóm "recommend", nhưng fallback 2D là **yêu cầu KPI**. Làm bản tối thiểu: một component SVG `GalaxyMap2D` dùng chung cho fallback và cho OG image (Vercel docs liệt kê SVG nhúng là tính năng được hỗ trợ của `@vercel/og`). Một component, hai chỗ dùng.
- 5.1 thay thế 5.4: điều hướng bàn phím đi qua các `<button>`/`<a>` HTML thật trong DOM mirror; chọn một repo thì camera bay tới hành tinh đó. Không cần thư viện a11y riêng cho scene.
- Theo mô hình 4 cấp của Lundgard & Satyanarayan, mô tả nên có: cấu trúc ("thiên hà gồm N hành tinh, màu theo ngôn ngữ"), thống kê ("repo nhiều sao nhất là X"), xu hướng ("70% repo là TypeScript"). Cấp 4 (ngữ cảnh miền) bỏ qua.

### P6 — Observability + regression testing

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| 6.1 RUM: `useReportWebVitals` + `sendBeacon` + frame-time sampling | Next.js docs `useReportWebVitals`; GoogleChrome/web-vitals; web.dev "Web Vitals"; Chrome docs "Long Animation Frames" | Docs | 2026; 2024 | N/A | N/A | Không áp dụng (đo lường, không tối ưu) | Thấp | Có | **80** | A |
| 6.2 Performance budget trên CI: byte budget (chặn cứng) + Lighthouse CI median 5 lần (cảnh báo) | GoogleChrome/lighthouse-ci; Lighthouse `variability.md`; Daly et al. | Docs; ICPE | 2026; 2020 | ICPE: B | 49 | Lighthouse docs: median của 5 lần chạy ổn định gấp đôi 1 lần. Không tìm thấy nghiên cứu peer-reviewed về hiệu quả bắt regression của Lighthouse CI | Thấp | Có | 77 | B |
| 6.3 Vitest snapshot cho hàm layout + Playwright smoke test | Playwright docs | Docs | 2026 | N/A | N/A | Không có số | Thấp | Có | 68 | C |
| 6.4 Playwright pixel-diff visual regression cho WebGL | Playwright docs "Visual comparisons"; Chromium SwiftShader docs | Docs | 2026 | N/A | N/A | Không có số. Playwright: render khác nhau theo OS, phiên bản, phần cứng, headless mode | Cao | Một phần | 49 | C |

Nhận xét:
- Rubric có 15 điểm cho "Performance improvement" nên các phương pháp đo/kiểm thử bị điểm thấp một cách cơ học. 6.2 và 6.3 là guardrail rẻ, vẫn nên có dù không đạt A (mục 4.9).
- Daly et al. (MongoDB, ICPE 2020) dùng change point detection vì kết quả performance test trên CI nhiễu. Suy ra: đặt ngưỡng cứng lên chỉ số thời gian của Lighthouse trên GitHub-hosted runner sẽ flaky; ngưỡng cứng chỉ nên đặt lên số byte (xác định).
- Vercel Speed Insights bản miễn phí: 10,000 event / 30 ngày (rolling), chỉ có Real Experience Score, không có breakdown từng CWV, vượt giới hạn thì dừng thu ít nhất 14 ngày. Không đủ để kiểm KPI → cần endpoint riêng.
- LoAF chỉ có trên Chrome/Edge 123+, không có Firefox/Safari → FPS phải đo bằng delta của `useFrame`, LoAF là phần bổ sung.

### Bằng chứng nền về tác động của tốc độ (dùng để đặt ngưỡng, không phải "method")

| Nguồn | Venue | Year | CORE | Citations | Nội dung đã kiểm chứng |
|---|---|---|---|---|---|
| Kohavi et al., "Online Controlled Experiments at Large Scale" | KDD | 2013 | A* | 454 | Bing làm chậm 10% user 100 ms và 10% khác 250 ms trong 2 tuần: "every 100msec improves revenue by 0.6%" (đọc từ PDF) |
| Miller, "Response time in man-computer conversational transactions" | AFIPS FJCC | 1968 | Chưa xác minh được | 1151 | Nguồn gốc của các ngưỡng 0.1 s / 1 s / 10 s (qua Nielsen 1993) |
| Card, Robertson, Mackinlay, "The information visualizer" | CHI | 1991 | Chưa xác minh được | 896 | Như trên |
| Nielsen, "Response Times: The 3 Important Limits" | NN/g (không peer-reviewed) | 1993 | N/A | N/A | 0.1 s: tức thời; 1.0 s: giới hạn giữ mạch suy nghĩ; 10 s: giới hạn giữ chú ý |
| web.dev "RAIL" | Chrome team | n/a | N/A | N/A | Response < 100 ms; frame ≤ 10 ms; interactive ≤ 5 s trên mobile tầm trung + slow 3G, lần sau < 2 s |
| web.dev "Web Vitals" (cập nhật 31/10/2024) | Chrome team | 2024 | N/A | N/A | Good: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, tính ở p75, tách mobile/desktop |
| web.dev "The business impact of Core Web Vitals" | Chrome team (case study do doanh nghiệp tự báo cáo) | n/a | N/A | N/A | Vodafone: LCP tốt hơn 31% → doanh số +8%; Tokopedia: LCP tốt hơn 55% → thời lượng phiên +23%; v.v. |
| Web Almanac 2025, "Performance" | HTTP Archive | 2026 (dữ liệu 07/2025) | N/A | N/A | 48% site mobile và 56% desktop đạt CWV; good INP mobile 77% |
| Arapakis, Bai, Cambazoglu, "Impact of response latency on user behavior in web search" | SIGIR | 2014 | A* | 177 | Nội dung: Chưa xác minh được (ACM DL trả 403) |

Lưu ý: các số của Kohavi là cho search engine có doanh thu quảng cáo. GitGalaxy không có doanh thu; dùng làm bằng chứng rằng độ trễ cỡ 100 ms có tác động đo được lên hành vi, không dùng để dự báo.

---

## 3. Verification log

| Hạng mục | Kiểm chứng bằng | Kết quả |
|---|---|---|
| Phiên bản Next.js hiện hành | nextjs.org/blog | 16.5 (02/12/2026). Next.js 17 sẽ bỏ webpack đầu 2027. Cache Components ra mắt ở 16.0.0 |
| `next/dynamic`, `ssr:false` | Next.js docs "Lazy Loading" (cập nhật 04/12/2026) | `ssr:false` không được dùng trong Server Component → phải đặt trong Client Component |
| Cache Components / PPR / ISR | Next.js docs "Caching" (cập nhật 15/12/2026) | `cacheComponents: true` + `partialPrefetching: true`; bật sẵn trong `create-next-app`. Param chưa biết → trả App Shell ngay, nâng cấp nền, cache cho lượt sau. Bot được nhận diện qua user agent và render động để metadata nằm trong `<head>` |
| `use cache` trên serverless | Như trên | Mặc định cache in-memory, không bền qua request trên serverless; cần `use cache: remote` nếu muốn bền |
| `ImageResponse` | Next.js docs (cập nhật 15/12/2026) | Import `next/og`; mặc định 1200x630; chỉ flexbox + tập con CSS; bundle tối đa 500KB; font `ttf`/`otf`/`woff` |
| `opengraph-image` | Next.js docs (cập nhật 12/11/2026) | `params` là Promise từ v16.0.0; ảnh sinh ra được cache mặc định trừ khi dùng Request-time API hoặc dữ liệu không cache |
| `optimizePackageImports` | Next.js docs | Vẫn experimental; `three`/drei **không** có trong danh sách mặc định |
| Vercel CDN cache | vercel.com/docs/caching/cdn-cache (16/12/2026) | Có trên mọi plan. Cần `s-maxage`; điều kiện: GET/HEAD, không `Authorization`, không `set-cookie`, ≤ 10MB. Cache theo region, best-effort |
| Vercel Function limits | vercel.com/docs/functions/limitations (11/12/2026) | Hobby: 300 s, 2 GB / 1 vCPU; response 4.5 MB; bundle 250 MB |
| Vercel Hobby | vercel.com/docs/plans/hobby (12/11/2026) | 100 GB transfer, 1,000,000 invocations, 4 CPU-hrs, 360 GB-hrs; vượt thì chờ 30 ngày |
| Điều khoản "Hobby chỉ dùng phi thương mại" | fair-use-guidelines, plans/hobby | **Chưa xác minh được** — hai trang đã đọc không chứa câu này |
| Vercel Compression | vercel.com/docs (08/11/2026) | gzip + Brotli; `application/json` được nén |
| Vercel Speed Insights | docs (23/09/2026) | Free: 10,000 event/30 ngày, chỉ RES |
| Vercel Blob | docs (16/12/2026) | Hobby: 1GB, 10,000 simple ops, 2,000 advanced ops, 10 GB transfer |
| R3F pitfalls / scaling / Canvas | r3f.docs.pmnd.rs | Đã đọc cả ba trang; site ghi v9.8.2 |
| Zustand transient updates | README trên GitHub (main) | Có mục "Transient updates (for often occurring state-changes)" |
| TanStack Query defaults | tanstack.com docs (latest) | Đã đọc; số phiên bản trên trang: Chưa xác minh được |
| WCAG 2.2 | w3.org/TR/WCAG22 | W3C Recommendation 12/12/2024. Nguyên văn SC 2.5.7 và 2.5.8: Chưa xác minh được (trang bị cắt) |
| `prefers-reduced-motion` | MDN | Baseline từ 01/2020 |
| Playwright snapshots | playwright.dev/docs/test-snapshots | pixelmatch; `threshold` mặc định 0.2 |
| Lighthouse variability | GitHub GoogleChrome/lighthouse | "The median Lighthouse score of 5 runs is twice as stable as 1 run"; khuyến cáo tránh CI miễn phí / burstable |
| Lighthouse CI | GitHub GoogleChrome/lighthouse-ci | Apache-2.0; ví dụ dùng `@lhci/cli@0.18.x`; phiên bản mới nhất: Chưa xác minh được |
| web-vitals | GitHub GoogleChrome/web-vitals | ~3K brotli; `onCLS` chỉ Chromium; Apache 2.0 |
| LoAF | developer.chrome.com | Chrome/Edge 123+; Firefox, Safari chưa hỗ trợ |
| SwiftShader fallback bị bỏ | Kết quả search (blink-dev, Chromium docs) | **Chưa đọc trang gốc.** Trạng thái rollout hiện tại: Chưa xác minh được |
| Web Almanac 2025 JavaScript chapter | almanac.httparchive.org/en/2025/javascript | 404 — dùng chương Page Weight và Performance thay thế |
| Kohavi KDD 2013 | PDF của tác giả, trích bằng `pdftotext` | Xác nhận nguyên văn câu 100 msec / 0.6% |
| Polaris | usenix.org (NSDI '16) | Xác nhận tiêu đề, tác giả, 34% median / 59% p95 |
| WProf | usenix.org (NSDI '13) | Xác nhận tiêu đề, tác giả, 35% critical path |
| Zong et al.; Lundgard & Satyanarayan; Viotti & Kinderkhedia | arxiv.org | Xác nhận tiêu đề, tác giả, venue; abstract được tóm tắt, không trích nguyên văn |
| Citation counts | Semantic Scholar Graph API | Lấy được cho 11 paper. Bị 429 với: WProf, Polaris, Lundgard & Satyanarayan, Viotti & Kinderkhedia → Chưa xác minh được |
| Năm của Miller | Semantic Scholar trả "1899" (dữ liệu lỗi) | Dùng 1968 theo NN/g |
| Năm của "Brotli" | Semantic Scholar: 2018; DBLP key gợi ý 2019 | Trang ACM chính thức: Chưa xác minh được |
| CORE rank | portal.core.edu.au, CORE2023 | SIGCOMM A*, WWW A*, KDD A*, SIGIR A*, ICSE A*, ASSETS A, IMC A, IEEE VIS A, ICPE B, EuroVis B, NSDI "National: USA". CHI: không tìm thấy dòng trong kết quả trả về → Chưa xác minh được |
| DOI của Vroom, Kohavi, Arapakis, Zong, Elavsky, Kim, Brotli, Daly, Miller, Card | Semantic Scholar (externalIds) | Khớp |
| Kích thước package | deno.bundlejs.com API | Bundlephobia chặn (Cloudflare). drei: lỗi |
| Official code của các paper | — | Không kiểm tra → Chưa xác minh được, trừ khi ghi khác ở mục 6 |

---

## 4. Recommended methods + repo mapping

Chỉ gồm tier A. Mỗi mục: problem → evidence → file → steps → benefit → risk → benchmark.

### 4.1 CDN cache cho galaxy JSON + Brotli (89, A)

- **Problem:** mỗi lượt xem galaxy không được chạm vào GitHub API hay Function nếu dữ liệu đã có.
- **Evidence:** Vercel CDN cache có trên Hobby; response của Function được cache khi có `s-maxage`; `stale-while-revalidate` trả bản cũ trong lúc làm mới nền. Brotli nhỏ hơn gzip 14% cho JS (Vercel docs); Alakuijala et al. (ACM TOIS) mô tả thuật toán.
- **File:** `apps/web/app/api/galaxy/[username]/route.ts`.
- **Steps:**
  1. Route Handler `GET` trả JSON đã normalize (schema từ `packages/galaxy-schema`).
  2. Header: `Cache-Control: public, max-age=0, s-maxage=3600, stale-while-revalidate=86400` (giá trị TTL là **Estimated**, chỉnh theo rate limit GitHub).
  3. Không đặt cookie, không đọc `Authorization` ở route này, nếu không CDN sẽ không cache.
  4. Chuẩn hoá `username` về chữ thường trước khi dùng làm cache key (redirect 308 từ dạng viết hoa) để không phân mảnh cache.
  5. 404 cho user không tồn tại cũng cache được (status 404 nằm trong danh sách cacheable) → chặn spam username giả đập vào GitHub API.
- **Expected benefit:** cache HIT không tốn invocation và không tốn Active CPU (theo mô hình CDN của Vercel). TTFB khi HIT: **Estimated impact** dưới 100 ms từ region gần.
- **Risks / trade-offs:** cache theo region và best-effort — galaxy ít người xem sẽ bị evict, lần sau là MISS; cần lớp bền phía sau (Upstash Redis, thuộc phạm vi agent khác). Dữ liệu cũ tối đa bằng `s-maxage` + SWR. Tương tác giữa header `Cache-Control` thủ công và Cache Components trong Route Handler: **Chưa xác minh được** — đọc "Route Handlers with Cache Components" trước khi code.
- **Benchmark:** tỉ lệ `x-vercel-cache: HIT`; TTFB p50/p95/p99 của `/api/galaxy/:username` tách HIT / MISS / STALE; kích thước response (raw và `Content-Encoding: br`) cho galaxy 10 / 100 / 1,000 repo.

### 4.2 Static shell + lazy canvas (85, A)

- **Problem:** three + R3F (hàng trăm kB gzip) chặn hydration của toàn bộ route nếu import tĩnh.
- **Evidence:** Next.js docs — lazy loading giảm lượng JavaScript cần để render route; Server Components tự code-split; với Cache Components, mọi route sinh static shell phục vụ thẳng từ CDN; param chưa biết nhận App Shell ngay rồi nâng cấp nền. WProf: computation tới 35% critical path.
- **File:**
  - `apps/web/next.config.ts` — `cacheComponents: true`, `partialPrefetching: true`.
  - `apps/web/app/galaxy/[username]/page.tsx` — Server Component: header, `<Suspense>` bọc phần đọc `params` + dữ liệu.
  - `apps/web/components/GalaxyCanvasLazy.tsx` — Client Component duy nhất chứa `dynamic(() => import('./GalaxyCanvas'), { ssr: false, loading })`.
  - `apps/web/components/GalaxyCanvas.tsx` — nơi duy nhất import `three`, `@react-three/fiber`, `@react-three/drei`.
- **Steps:**
  1. Không await `params` ở cấp layout/page; truyền promise xuống trong `<Suspense>` (đúng mẫu "Maximizing the static shell").
  2. Hàm lấy dữ liệu dùng `'use cache'` + `cacheLife`, tham số là `username`.
  3. `loading` của `dynamic` là placeholder có kích thước cố định (full-viewport) để CLS = 0.
  4. Thêm lint rule `no-restricted-imports` cấm import `three` / `@react-three/*` ngoài `GalaxyCanvas.tsx` và `packages/galaxy-engine`. Đây là thứ giữ cho code-splitting không bị phá về sau.
  5. Bỏ GSAP: camera fly-to làm bằng lerp/damp trong `useFrame` (R3F docs khuyến nghị animate trong frame loop). Tiết kiệm tối đa 28 kB gzip (đo bằng bundlejs).
- **Expected benefit:** LCP đến từ HTML của shell, không phụ thuộc chunk 3D. **Estimated impact**: JS của route trước khi canvas tải giảm bằng đúng kích thước chunk 3D.
- **Risks / trade-offs:** thêm một request cho chunk (docs: mỗi lazy component thêm một network request). `use cache` mặc định in-memory, không bền trên serverless → đừng coi nó là cache chính; CDN (4.1) mới là cache chính. Bot nhận render động: nếu nguồn dữ liệu lỗi lúc request, bot nhận 500 → `generateMetadata` phải có nhánh fallback tĩnh.
- **Benchmark:** JS kB (gzip) của route `/galaxy/[username]` trước và sau khi chunk canvas tải (Next.js bundle analyzer); LCP, TBT, CLS (Lighthouse, median 5 lần); so với baseline import tĩnh.

### 4.3 DOM mirror (84, A)

- **Problem:** canvas không có nội dung cho screen reader, không có LCP element nhanh, không có gì khi WebGL hỏng.
- **Evidence:** WCAG 2.2 SC 1.1.1 và 2.1.1 (Level A). MDN: canvas không expose cho accessibility tools, cần nội dung thay thế. Zong et al. 2022: trải nghiệm screen reader cần ba chiều structure / navigation / description; 13 người tham gia. Lundgard & Satyanarayan 2022: mô hình 4 cấp nội dung mô tả. Kim et al. 2021, Elavsky et al. 2022 (Chartability): khung đánh giá.
- **File:** `apps/web/components/GalaxyOutline.tsx` (Server Component), dùng trong `apps/web/app/galaxy/[username]/page.tsx`.
- **Steps:**
  1. Render ở server: `<h1>` tên user, một đoạn tóm tắt (cấp 1–3 của Lundgard: cấu trúc, thống kê, xu hướng), rồi `<ul>` repo nhóm theo ngôn ngữ; mỗi repo là `<button>` thật.
  2. Trên desktop, đây là panel bên; kích hoạt một `<button>` → ghi `selectedRepoId` vào Zustand → camera bay tới hành tinh. Bàn phím (Tab/Enter) hoạt động miễn phí vì là HTML chuẩn.
  3. `<canvas>` đặt `aria-hidden="true"`; không tự bắt focus.
  4. Một vùng `aria-live="polite"` thông báo hành tinh đang chọn.
  5. Kiểm tra bằng Chartability thủ công trước khi release.
- **Expected benefit:** một component giải quyết ba việc (a11y, LCP text, fallback khi không có WebGL) và cả SEO. **Estimated impact**: LCP element là text trong HTML → LCP xấp xỉ FCP.
- **Risks / trade-offs:** 1,000 repo = 1,000 nút trong DOM. Giới hạn hiển thị top N theo stars + "Show all" (render phần còn lại khi bấm). HTML to hơn làm tăng kích thước shell.
- **Benchmark:** LCP element có phải là text không (Lighthouse); kích thước HTML; kiểm thử thủ công với VoiceOver/NVDA: tìm repo nhiều sao nhất chỉ bằng bàn phím trong bao nhiêu thao tác.

### 4.4 Transient state (83, A)

- **Problem:** state thay đổi 60 lần/giây (camera, hover, tiến độ animation) nếu đi qua React sẽ re-render UI mỗi frame.
- **Evidence:** R3F "Performance pitfalls": không `setState` trong `useFrame` hay fast event; mutate ref; dùng delta; đọc store bằng `getState()` thay vì bind reactive. Zustand README: `subscribe` cho phép bind vào một phần state mà không re-render.
- **File:** `apps/web/stores/galaxyStore.ts`, `apps/web/components/GalaxyCanvas.tsx`, `apps/web/hooks/`.
- **Steps:**
  1. Chia store làm hai nhóm theo quy ước đặt tên: state rời rạc (`selectedRepoId`, `filters`, `quality`) — UI subscribe bằng selector; state liên tục (`cameraTarget`, `hoveredIndex`) — chỉ đọc bằng `useGalaxyStore.getState()` bên trong `useFrame`.
  2. Hành tinh là một `InstancedMesh`; vị trí ghi thẳng vào `instanceMatrix` qua ref. R3F docs: giữ draw call dưới vài trăm, tối đa 1,000.
  3. Không tạo `Vector3`/`Matrix4` mới trong `useFrame`; cấp phát sẵn ngoài loop.
  4. Chuyển cảnh nặng bọc trong `startTransition`.
- **Expected benefit:** không có số từ nguồn. **Estimated impact**: 0 React commit mỗi frame ở trạng thái nghỉ.
- **Risks / trade-offs:** hai cách đọc store dễ bị dùng lẫn; cần quy ước + review. State đọc bằng `getState()` không tự cập nhật UI — đúng chủ ý.
- **Benchmark:** React Profiler: số commit trong 10 s orbit (mục tiêu 0); frame time p50/p95/p99 với 100 / 1,000 / 5,000 instance, desktop và CPU throttle 4x.

### 4.5 OG image bằng `next/og` (83, A)

- **Problem:** ảnh preview khi chia sẻ, $0.
- **Evidence:** Next.js docs `ImageResponse`; Vercel docs: `@vercel/og` tự thêm header để cache trên CDN; Vercel blog 2022 (tự báo cáo): P99 TTFB 4.96 s → 0.99 s so với Chromium.
- **File:** `apps/web/app/api/og/[username]/route.tsx` (giữ URL theo spec) hoặc `apps/web/app/galaxy/[username]/opengraph-image.tsx`. Chọn Route Handler vì spec đã cố định `/api/og/:username`; tham chiếu nó từ `generateMetadata`.
- **Steps:**
  1. Lấy dữ liệu đã normalize qua cùng hàm cache với trang.
  2. Chạy hàm layout có seed từ `packages/galaxy-engine`, chiếu xuống 2D, vẽ top ~150 hành tinh bằng `<svg><circle/></svg>` + tên user + 3 con số. Giới hạn số node để Satori nhanh (**Estimated**).
  3. Một font `ttf` duy nhất, đọc ở module scope; giữ tổng bundle < 500KB.
  4. Đặt `Cache-Control` với `s-maxage` dài + SWR; thêm `Allow: /api/og/*` vào `robots.txt` (khuyến nghị của Vercel docs).
  5. Validate `username` bằng regex username của GitHub trước khi làm bất cứ việc gì (trust boundary).
- **Expected benefit:** theo Vercel: ~800 ms trung bình mỗi ảnh khi MISS; HIT phục vụ từ CDN.
- **Risks / trade-offs:** ảnh là bản 2D cách điệu, **không** phải screenshot của scene 3D. Satori chỉ có flexbox + tập con CSS, không `display: grid`. Class Tailwind không dùng trực tiếp được (hỗ trợ Tailwind ở dạng Experimental theo Vercel docs). Sinh ảnh tốn Active CPU (Hobby: 4 CPU-hrs/tháng) → cache dài là bắt buộc.
- **Benchmark:** thời gian sinh ảnh p50/p95/p99 khi MISS với 10 / 100 / 1,000 repo; kích thước PNG; tỉ lệ HIT; kiểm tra bằng debugger của các nền tảng chia sẻ.

### 4.6 `prefers-reduced-motion` + Pause (82, A)

- **Problem:** galaxy tự quay vô hạn; fly-through là dạng scale/pan — đúng loại kích hoạt rối loạn tiền đình theo MDN.
- **Evidence:** WCAG 2.2 SC 2.2.2 (A): chuyển động tự bắt đầu, kéo dài > 5 s phải có cơ chế pause/stop/hide. SC 2.3.3 (AAA): animation do tương tác phải tắt được. MDN: media feature baseline từ 01/2020.
- **File:** `apps/web/hooks/useReducedMotion.ts`, `apps/web/components/GalaxyCanvas.tsx`, `apps/web/components/MotionToggle.tsx`.
- **Steps:**
  1. `matchMedia('(prefers-reduced-motion: reduce)')` + lắng nghe `change` → `motion: 'full' | 'reduced'` trong store; người dùng ghi đè được bằng nút Pause luôn hiển thị.
  2. Khi `reduced`: tắt auto-rotate và quỹ đạo, camera "cut" thay vì bay, `frameloop="demand"` + `invalidate()` khi có tương tác.
  3. Không có hiệu ứng nhấp nháy > 3 lần/giây (SC 2.3.1).
- **Expected benefit:** tuân thủ Level A. Phụ: chế độ `demand` giảm tiêu thụ pin (R3F docs, không có số).
- **Risks / trade-offs:** hai đường render (liên tục / theo yêu cầu) phải cùng được test.
- **Benchmark:** Playwright với `reducedMotion: 'reduce'`: đếm số frame render trong 5 s không tương tác (mục tiêu 0).

### 4.7 Server normalize, layout là hàm thuần có seed (81, A)

- **Problem:** tính ở đâu để payload nhỏ, cache được, và OG + fallback 2D dùng lại được.
- **Evidence:** web.dev: Worker là để giảm rủi ro, có overhead giao tiếp; ngưỡng long task 50 ms. Vercel: response 4.5 MB, CDN cache 10 MB. Next.js: hàm thuần chạy được ở cả prerender lẫn client.
- **File:** `packages/github-sdk` (fetch), `packages/galaxy-schema` (kiểu + validate), `packages/galaxy-engine/src/layout.ts` (hàm `layout(data, seed) → Float32Array`), gọi từ `GalaxyCanvas.tsx`, `GalaxyMap2D.tsx`, `api/og/[username]/route.tsx`.
- **Steps:**
  1. Server: gọi GitHub, normalize, trả JSON gọn (không gửi vị trí).
  2. `layout()` thuần, không phụ thuộc DOM/three, seed = hash của username → cùng input cho cùng output ở mọi nơi.
  3. Client gọi `layout()` một lần trong `useMemo`, ghi thẳng vào typed array của `InstancedMesh`.
  4. Đặt `performance.mark` quanh `layout()`; nếu > 50 ms ở CPU throttle 4x với 1,000 repo thì mới chuyển sang Worker (Next.js/Turbopack bundle sẵn `new Worker(new URL(...))`), truyền `Float32Array.buffer` dạng transferable.
- **Expected benefit:** payload không chứa toạ độ; đổi thuật toán layout không làm mất hiệu lực cache dữ liệu. **Estimated impact** về thời gian.
- **Risks / trade-offs:** layout phải xác định tuyệt đối (không `Math.random()`, không phụ thuộc thứ tự object key) — bắt bằng snapshot test. Nếu sau này layout thành force-directed/N-body thì kết luận "main thread là đủ" hết đúng, đo lại.
- **Benchmark:** thời gian `layout()` p50/p95 với 100 / 1,000 / 5,000 repo, desktop và throttle 4x/6x; số long task; kích thước JSON raw / Brotli.

### 4.8 RUM (80, A)

- **Problem:** KPI "60 FPS", "< 1 s" chỉ có nghĩa khi đo trên thiết bị người dùng thật, ở p75.
- **Evidence:** Next.js `useReportWebVitals` (TTFB, FCP, LCP, CLS, INP); web-vitals khuyến nghị `sendBeacon` và flush khi `visibilitychange`; web.dev: đánh giá ở p75, tách mobile/desktop; LoAF chỉ Chromium 123+.
- **File:** `apps/web/components/WebVitals.tsx` (client, import vào `app/layout.tsx`), `apps/web/hooks/useFrameStats.ts`, `apps/web/app/api/rum/route.ts`.
- **Steps:**
  1. `useReportWebVitals(cb)` với `cb` có reference ổn định (docs cảnh báo trùng lặp nếu đổi reference).
  2. `useFrameStats`: gom delta của `useFrame` vào histogram cố định (ví dụ các bucket ≤ 16.7 / ≤ 33 / ≤ 50 / > 50 ms), không cấp phát mỗi frame.
  3. Metric tuỳ biến `time-to-first-planet`: `performance.mark` ở frame đầu tiên có instance.
  4. Khi `visibilitychange → hidden`: `sendBeacon` một bản ghi gộp (CWV + histogram + TTFP + loại thiết bị + số repo). Lấy mẫu 10–25%.
  5. `/api/rum`: validate kích thước và kiểu, tăng bộ đếm histogram (Upstash Redis `HINCRBY`). Không lưu IP, user agent thô hay username.
- **Expected benefit:** không cải thiện hiệu năng trực tiếp; cho phép kiểm KPI.
- **Risks / trade-offs:** mỗi beacon là một invocation (Hobby: 1,000,000/tháng) → phải lấy mẫu. `onCLS` chỉ Chromium. Endpoint công khai nên bị spam được → rate limit + giới hạn body.
- **Benchmark:** tự thân là công cụ đo. Kiểm tra overhead: frame time có/không có `useFrameStats`.

### 4.9 Guardrail tối thiểu (tier B/C — không thuộc nhóm recommend, nhưng rẻ)

- **Byte budget trên CI** (`.github/workflows/ci.yml`): sau `next build`, fail nếu JS gzip của route `/galaxy/[username]` (không tính chunk canvas) hoặc chunk canvas vượt ngưỡng. Ngưỡng đặt bằng số đo ở tuần 1 cộng 10%. Xác định, không flaky.
- **Lighthouse CI**: `numberOfRuns: 5`, lấy median, chỉ `warn` cho chỉ số thời gian. Lý do: runner miễn phí dao động (Lighthouse docs).
- **Vitest snapshot** cho `layout()` (`packages/galaxy-engine/src/layout.test.ts`): bắt mọi thay đổi vô tình về hình dạng galaxy mà không cần GPU.
- **Playwright smoke** (`apps/web/e2e/galaxy.spec.ts`): trang tải, không có lỗi console, DOM mirror có N mục, canvas không trống. Không pixel-diff. WebGL headless trên CI cần cờ SwiftShader tường minh (**Chưa xác minh được** cờ chính xác cho phiên bản Chrome hiện hành); nếu không tạo được context thì test nhánh fallback — vẫn có giá trị.
- **Fallback 2D** (`apps/web/components/GalaxyMap2D.tsx`): SVG từ `layout()`, dùng làm `fallback` của R3F `<Canvas>`, trong error boundary, và làm thân của OG image. Phát hiện: `getContext('webgl2') ?? getContext('webgl')` trả `null`, thử thêm `failIfMajorPerformanceCaveat: true` để đẩy máy không có GPU sang 2D; lắng nghe `webglcontextlost`.

---

## 5. Benchmark plan

### 5.1 Định nghĩa lại KPI (đề xuất)

"Cached galaxy load < 1 s" → tách thành ba chỉ số, đều ở p75 theo cách tính của CWV:

| Chỉ số | Định nghĩa | Mục tiêu desktop | Mục tiêu mobile tầm trung |
|---|---|---|---|
| LCP | Web Vitals chuẩn; element là text của shell / DOM mirror | ≤ 1.0 s khi CDN HIT (**Estimated target**) | ≤ 2.5 s (ngưỡng good của CWV) |
| TTFP (time-to-first-planet) | `navigationStart` → frame đầu có instance | ≤ 1.0 s khi lượt truy cập lặp lại, JS đã cache (**Estimated target**) | ≤ 3 s (**Estimated target**; RAIL cho phép interactive ≤ 5 s trên slow 3G) |
| INP | Web Vitals chuẩn | ≤ 200 ms | ≤ 200 ms |
| CLS | Web Vitals chuẩn | ≤ 0.1 (mục tiêu thực tế: 0) | ≤ 0.1 |
| Frame time | Histogram từ `useFrame` | p95 ≤ 16.7 ms | p95 ≤ 33 ms, có adaptive DPR |

Mốc 1.0 s lấy từ giới hạn "giữ mạch suy nghĩ" (Nielsen 1993, dẫn Miller 1968 và Card et al. 1991). Mục tiêu TTFP ≤ 1 s cho lượt truy cập đầu trên mobile là không thực tế với vài trăm kB JS 3D; không nên cam kết.

### 5.2 Biến thể

| Biến thể | Mô tả |
|---|---|
| Baseline | Canvas import tĩnh trong client page; fetch dữ liệu ở client, không cache; layout trên main thread |
| A | Baseline + static shell + lazy canvas (4.2) + DOM mirror (4.3) |
| B | A + CDN cache (4.1) |
| C | B + Worker cho layout + transferable (2.2) — chỉ chạy nếu đo thấy long task |
| D | B + JSON dạng cột so với JSON mảng object; tuỳ chọn so với binary |

### 5.3 Chỉ số và cách đo

| Chỉ số | Công cụ | Ghi chú |
|---|---|---|
| TTFB p50/p95/p99 (HIT / MISS / STALE) | `curl -w` lặp 100 lần / region; header `x-vercel-cache` | Trên preview deployment thật, không phải localhost |
| LCP, CLS, TBT | Lighthouse, 5 lần, lấy median | Preset desktop và mobile mặc định (throttle mô phỏng) |
| INP | RUM (4.8); lab: Playwright kịch bản click + CDP CPU throttle 4x | Lighthouse không đo được INP (web.dev) |
| JS kB (gzip/Brotli) theo route và theo chunk | Next.js bundle analyzer; kích thước file trong `.next` | Ghi riêng: shell, chunk canvas |
| TTFP | `performance.measure`, Playwright đọc lại; 20 lần mỗi cấu hình | Cold (cache trống) và warm |
| Frame time p50/p95/p99 | `useFrameStats`; Chrome tracing để đối chiếu | 100 / 1,000 / 5,000 repo |
| Thời gian `layout()` | `performance.measure`; Vitest bench | Throttle 1x / 4x / 6x |
| Kích thước payload | `curl` với `Accept-Encoding: br` và không nén | 10 / 100 / 1,000 repo |
| Thời gian sinh OG khi MISS | `curl -w`, 50 username khác nhau | p50/p95/p99 |

### 5.4 Thiết bị

- Desktop: máy dev, Chrome stable, không throttle; thêm một lần ở CPU 4x.
- Mobile tầm trung: một máy Android thật qua `chrome://inspect` nếu có; nếu không, Chrome DevTools/CDP: CPU slowdown 4x + mạng "Slow 4G". Ghi rõ đây là giả lập.
- Firefox và Safari: chạy smoke + đo TTFP (không có LoAF, không có `onCLS`).

### 5.5 Tiêu chí chấp nhận

- A so với Baseline: JS của route trước canvas giảm; LCP không tăng; CLS = 0.
- B so với A: TTFB p95 khi HIT thấp hơn MISS rõ rệt; tỉ lệ HIT sau warm-up ghi lại làm baseline.
- C chỉ được merge nếu loại bỏ được ít nhất một long task > 50 ms đã đo thấy.
- D: chỉ đổi định dạng nếu kích thước sau Brotli giảm đáng kể (đặt ngưỡng sau khi có số baseline).

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. CORE: CORE2023 qua portal.core.edu.au, 2026-12-22.

### Papers

1. **Online Controlled Experiments at Large Scale**
   - Authors: Ron Kohavi, Alex Deng, Brian Frasca, Toby Walker, Ya Xu, Nils Pohlmann
   - Year: 2013 · Venue: KDD · CORE: A* · Citations: 454
   - DOI: 10.1145/2487575.2488217 · URL: https://ai.stanford.edu/~ronnyk/2013%20controlledExperimentsAtScale.pdf
   - Official GitHub: N/A · Benchmark: thí nghiệm làm chậm trên Bing (10% user +100 ms, 10% +250 ms, 2 tuần)
   - Key contribution: mỗi 100 ms cải thiện tương ứng 0.6% doanh thu.

2. **Demystifying Page Load Performance with WProf**
   - Authors: Xiao Sophia Wang, Aruna Balasubramanian, Arvind Krishnamurthy, David Wetherall
   - Year: 2013 · Venue: NSDI '13, pp. 473–485 · CORE: "National: USA" · Citations: Chưa xác minh được
   - DOI: N/A (USENIX) · URL: https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/wang_xiao
   - Official GitHub: Chưa xác minh được · Benchmark: 350 trang
   - Key contribution: computation tới 35% critical path; JS đồng bộ chặn parsing; cache không giảm PLT tỉ lệ thuận.

3. **Polaris: Faster Page Loads Using Fine-grained Dependency Tracking**
   - Authors: Ravi Netravali, Ameesh Goyal, James Mickens, Hari Balakrishnan
   - Year: 2016 · Venue: NSDI '16 · CORE: "National: USA" · Citations: Chưa xác minh được
   - DOI: N/A (USENIX) · URL: https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/netravali
   - Official GitHub: Chưa xác minh được · Benchmark: 200 trang
   - Key contribution: PLT giảm 34% median, 59% p95.

4. **Vroom: Accelerating the Mobile Web with Server-Aided Dependency Resolution**
   - Authors: Vaspol Ruamviboonsuk, Ravi Netravali, Muhammed Uluyol, Harsha V. Madhyastha
   - Year: 2017 · Venue: SIGCOMM · CORE: A* · Citations: 62
   - DOI: 10.1145/3098822.3098851 · URL: https://doi.org/10.1145/3098822.3098851
   - Official GitHub: Chưa xác minh được · Benchmark: Chưa xác minh được
   - Key contribution: Chưa xác minh được ngoài tiêu đề (không đọc toàn văn).

5. **Impact of response latency on user behavior in web search**
   - Authors: Ioannis Arapakis, Xiao Bai, B. Barla Cambazoglu
   - Year: 2014 · Venue: SIGIR · CORE: A* · Citations: 177
   - DOI: 10.1145/2600428.2609627 · URL: https://dl.acm.org/doi/10.1145/2600428.2609627 (403 khi truy cập)
   - Official GitHub: N/A · Benchmark: Chưa xác minh được · Key contribution: Chưa xác minh được.

6. **Response time in man-computer conversational transactions**
   - Authors: Robert B. Miller
   - Year: 1968 (theo NN/g; Semantic Scholar ghi sai 1899) · Venue: AFIPS Fall Joint Computer Conference · CORE: Chưa xác minh được · Citations: 1151
   - DOI: 10.1145/1476589.1476628 · URL: https://doi.org/10.1145/1476589.1476628
   - Official GitHub: N/A · Benchmark: N/A · Key contribution: nguồn gốc các ngưỡng thời gian phản hồi (qua Nielsen; không đọc bản gốc).

7. **The information visualizer, an information workspace**
   - Authors: Stuart K. Card, George G. Robertson, Jock D. Mackinlay
   - Year: 1991 · Venue: CHI · CORE: Chưa xác minh được · Citations: 896
   - DOI: 10.1145/108844.108874 · URL: https://doi.org/10.1145/108844.108874
   - Official GitHub: N/A · Benchmark: N/A · Key contribution: như mục 6 (qua Nielsen; không đọc bản gốc).

8. **Brotli: A General-Purpose Data Compressor**
   - Authors: Jyrki Alakuijala, Andrea Farruggia, Paolo Ferragina, Eugene Kliuchnikov, Robert Obryk, Zoltan Szabadka, Lode Vandevenne
   - Year: 2018 (Semantic Scholar; DBLP key gợi ý 2019) · Venue: ACM Transactions on Information Systems · CORE: N/A (journal) · Citations: 93
   - DOI: 10.1145/3231935 · URL: https://doi.org/10.1145/3231935
   - Official GitHub: Chưa xác minh được · Benchmark: Chưa xác minh được (không đọc toàn văn)
   - Key contribution: mô tả định dạng nén Brotli. Tiêu đề đầy đủ lấy từ kiến thức chung; Semantic Scholar chỉ ghi "Brotli".

9. **Rich Screen Reader Experiences for Accessible Data Visualization**
   - Authors: Jonathan Zong, Crystal Lee, Alan Lundgard, JiWoong Jang, Daniel Hajas, Arvind Satyanarayan
   - Year: 2022 · Venue: Computer Graphics Forum (Proc. EuroVis) · CORE: EuroVis B · Citations: 128
   - DOI: 10.1111/cgf.14519 · URL: https://arxiv.org/abs/2205.04917
   - Official GitHub: Chưa xác minh được · Benchmark: nghiên cứu hỗn hợp với 13 người mù / thị lực kém
   - Key contribution: ba chiều thiết kế structure, navigation, description.

10. **Accessible Visualization via Natural Language Descriptions: A Four-Level Model of Semantic Content**
    - Authors: Alan Lundgard, Arvind Satyanarayan
    - Year: 2022 · Venue: IEEE TVCG (Proc. InfoVis / IEEE VIS) · CORE: IEEE VIS A · Citations: Chưa xác minh được
    - DOI: 10.1109/TVCG.2021.3114770 · URL: https://arxiv.org/abs/2110.04406
    - Official GitHub: Chưa xác minh được · Benchmark: 2,147 câu; 30 người mù + 90 người sáng mắt
    - Key contribution: mô hình 4 cấp nội dung ngữ nghĩa của mô tả.

11. **Accessible Visualization: Design Space, Opportunities, and Challenges**
    - Authors: Nam Wook Kim, Shakila Cherise Joyner, Amalia Riegelhuth, Yea-Seul Kim
    - Year: 2021 · Venue: Computer Graphics Forum · CORE: N/A (journal; EuroVis B nếu tính theo hội nghị) · Citations: 162
    - DOI: 10.1111/cgf.14298 · URL: https://doi.org/10.1111/cgf.14298
    - Official GitHub: N/A · Benchmark: Chưa xác minh được · Key contribution: Chưa xác minh được ngoài tiêu đề.

12. **How accessible is my visualization? Evaluating visualization accessibility with Chartability**
    - Authors: Frank Elavsky, Cynthia Bennett, Dominik Moritz
    - Year: 2022 · Venue: Computer Graphics Forum · CORE: N/A (journal; EuroVis B) · Citations: 89
    - DOI: 10.1111/cgf.14522 · URL: https://doi.org/10.1111/cgf.14522
    - Official GitHub: Chưa xác minh được · Benchmark: Chưa xác minh được · Key contribution: bộ heuristic đánh giá accessibility cho visualization (theo tiêu đề).

13. **The Use of Change Point Detection to Identify Software Performance Regressions in a Continuous Integration System**
    - Authors: David Daly, William Brown, Henrik Ingo, Jim O'Leary, David Bradford
    - Year: 2020 · Venue: ICPE · CORE: B · Citations: 49
    - DOI: 10.1145/3358960.3375791 · URL: https://arxiv.org/abs/2003.00584
    - Official GitHub: Chưa xác minh được · Benchmark: hệ thống CI của MongoDB (theo kiến thức chung; không đọc toàn văn trong phiên này)
    - Key contribution: change point detection thay cho ngưỡng cố định trên dữ liệu performance nhiễu.

14. **A Survey of JSON-compatible Binary Serialization Specifications**
    - Authors: Juan Cruz Viotti, Mital Kinderkhedia
    - Year: 2022 · Venue: arXiv preprint (cs.DB), không peer-reviewed · CORE: N/A · Citations: Chưa xác minh được
    - DOI: 10.48550/arXiv.2201.02089 · URL: https://arxiv.org/abs/2201.02089
    - Official GitHub: Chưa xác minh được · Benchmark: N/A (survey) · Key contribution: so sánh định dạng schema-driven và schema-less.

### Tài liệu chính thức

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
- Công cụ đo kích thước: https://bundlejs.com (API `deno.bundlejs.com`)

### Chưa xác minh được (tổng hợp)

- Citation count: WProf, Polaris, Lundgard & Satyanarayan, Viotti & Kinderkhedia (Semantic Scholar trả 429).
- CORE rank của CHI và AFIPS.
- Nội dung chi tiết của Vroom, Arapakis et al., Kim et al., Elavsky et al., Daly et al., Brotli (chỉ xác minh metadata).
- Official code repository của mọi paper.
- Kích thước `@react-three/drei`; thành phần của con số 259 kB cho `@react-three/fiber`.
- Điều khoản phi thương mại của Vercel Hobby.
- Trạng thái hiện tại của việc Chrome bỏ SwiftShader fallback và cờ cần cho headless CI (chỉ thấy qua kết quả search).
- Tương tác giữa `Cache-Control` thủ công và Cache Components trong Route Handler.
- Phiên bản / tình trạng bảo trì của `@react-three/a11y`.
- Mọi con số ghi "Estimated" trong tài liệu này.
