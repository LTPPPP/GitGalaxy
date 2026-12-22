# 07 — Verification (fact-check độc lập cho báo cáo 01–06)

> Ngày kiểm: 2026-12-22. Phạm vi đọc: mục "Recommended methods" và "References" của 6 báo cáo (cộng vài dòng "Verification log" khi cần xem nguyên văn claim).
> Nguyên tắc: chỉ ghi CONFIRMED khi đã tải được trang/PDF chứa thông tin đó trong phiên này. Không sửa 6 báo cáo.
> Về trích dẫn: do giới hạn bản quyền của công cụ, bằng chứng được **diễn giải kèm vị trí trong nguồn** (mục, bảng, số dòng) thay vì chép nguyên câu; chỉ giữ một câu trích nguyên văn (mục A7). Số liệu và tên API được ghi đúng như trong nguồn.
> PDF được tải bằng WebFetch rồi trích text bằng `pdftotext` cục bộ.

---

## A. Kiểm tra các claim tác động lớn

| # | Báo cáo | Claim | Kết luận | Bằng chứng (đã tải) |
|---|---|---|---|---|
| 1a | 01 | Từ 07/2026 GitHub giới hạn danh sách stargazer cho admin + collaborator | **CONFIRMED** | https://docs.github.com/en/rest/activity/starring — trang ghi mốc "In July 2026" và nói quyền truy cập endpoint liệt kê stargazer chỉ còn cho admin và collaborator. Ngày 22/07: chú thích biểu đồ trong bài GitHub Blog (URL dưới) ghi truy cập bị hạn chế ngày July 22. |
| 1b | 01 | Endpoint mới `GET /repos/{owner}/{repo}/stargazers/history` | **CONFIRMED** (có một điểm lệch nhỏ) | Cùng trang docs: mục "Get repository star history", trả star gộp theo tuần lịch, mới nhất trước; `per_page` max 30, `page` max 100; mã 200 và 422 (validation failed / spammed). Bài blog https://blog.github.com/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/ (Cuilty & Iyer, 2026-10-14): `react/react` ~24 request thay cho ~2.511. **Lệch nhỏ:** URL trong báo cáo 01 (`github.blog/...`) trả 301 sang `blog.github.com/...`; bài blog không ghi path của endpoint mới (path chỉ có trong docs). |
| 2 | 01 | Conditional request trả 304 không tính vào primary rate limit | **CONFIRMED, có điều kiện** | https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api — 304 không tính vào primary rate limit **chỉ khi** request có header `Authorization` hợp lệ. Bảng M1.2 của 01 đã ghi "khi có auth"; dòng verification log (dòng 96) thì bỏ điều kiện này. |
| 3 | 01 | XFetch: Vattani, Chierichetti, Lowenstein, PVLDB 8(8), 2015; trace Goodreads "không stampede > 8" | **CONFIRMED** | https://www.vldb.org/pvldb/vol8/p886-vattani.pdf — trang 1: tiêu đề, 3 tác giả, footer "Proceedings of the VLDB Endowment, Vol. 8, No. 8", copyright 2015. Phần thực nghiệm (quanh Figure 5): với phân phối mũ, đa số stampede cỡ 1–2 và không cái nào lớn hơn 8; phân phối uniform trung bình gần 10. Thuật toán có chữ ký `XFetch(key, ttl; β = 1)`. Lưu ý: "8" là kết quả trên **một** cache item của goodreads.com, không phải bảo đảm chung. |
| 4 | 01 | Brito, Mombach, Valente, "Migrating to GraphQL: A Practical Assessment", SANER 2019; −94% field, −99% byte | **CONFIRMED** | https://arxiv.org/abs/1906.07535 — abstract ghi giảm 94% (số field) và 99% (số byte), đều là median; comment: accepted tại 26th SANER. Crossref DOI 10.1109/SANER.2019.8667986 khớp title/tác giả/năm. |
| 5 | 01/05 | Vercel CDN tôn trọng `s-maxage`, `stale-while-revalidate`, `stale-if-error` từ Route Handler | **CONFIRMED** | https://vercel.com/docs/caching/cdn-cache (lastUpdated 2026-12-16) — mục "Using Vercel Functions" liệt kê đủ 3 tổ hợp directive (gồm `stale-if-error`); mục cuối khẳng định CDN hỗ trợ `stale-if-error`; ví dụ là `app/api/.../route.ts`. Cũng xác nhận: status cacheable gồm 200/404/410/301/302/307/308; request có `Authorization` hoặc response có `set-cookie` thì không cache; giới hạn 10MB; cache theo region, best-effort. Chi tiết thêm: trang "Limits" chỉ liệt kê max 1 năm cho `s-maxage`, `max-age`, `stale-while-revalidate` (không nhắc giới hạn của `stale-if-error`). |
| 6 | 06 | Ghemawat et al., "Towards Modern Development of Cloud Applications", HotOS '23; 28 vs 78 cores, 2,66 vs 5,47 ms median | **CONFIRMED** | https://pages.cs.wisc.edu/~rgrandl/papers/ms.pdf — Table 2 "Performance Results": QPS 10000 cả hai; Average Number of Cores 28 (prototype) / 78 (baseline); Median Latency 2.66 / 5.47 ms. Đoạn sau bảng: co-locate → 9 cores, 0.38 ms. Abstract: tới 15× latency, 9× cost. Crossref DOI 10.1145/3593856.3595909: năm 2023, HotOS workshop thứ 19, tác giả đầu Ghemawat. |
| 7a | 06 | `runtime = 'edge'` deprecated từ Next.js 16.3 | **CONFIRMED** | https://vercel.com/docs/functions/runtimes/edge (lastUpdated 2026-12-14) — trích nguyên văn: "Starting in Next.js 16.3, setting `runtime = 'edge'` is deprecated." Cùng trang khuyến nghị chuyển sang Node.js; code size Hobby 1 MB. |
| 7b | 05 | Next.js 16.5 tồn tại | **CONFIRMED** | https://nextjs.org/blog — bài "Next.js 16.5" ngày 2026-12-02; 16.4 ngày 2026-10-06; 16.3 ngày 2026-08-03; bài 2026-12-16 nói Next.js 17 bỏ webpack đầu 2027. |
| 7c | 05 | "Cache Components" là tên hiện hành của feature | **CONFIRMED** | https://nextjs.org/docs/app/getting-started/caching (lastUpdated 2026-12-15) — bật bằng `cacheComponents: true` + `partialPrefetching: true`; trang ghi Cache Components ra mắt ở 16.0.0; PPR được mô tả là hành vi mặc định khi bật Cache Components. |
| 7d | 05 | `next/dynamic` với `ssr:false` phải nằm trong Client Component | **CONFIRMED** | https://nextjs.org/docs/app/guides/lazy-loading (lastUpdated 2026-12-04) — ghi rõ `ssr: false` không được hỗ trợ trong Server Component, sẽ báo lỗi, phải chuyển vào Client Component. **Ghi chú thêm (không phải lỗi của 05):** cùng trang nay đề xuất `use(browser())` trong `<Suspense>` cho component chỉ render được ở browser; `ssr:false` dành cho module đọc `window`/`document` lúc import (đúng trường hợp three.js). |
| 8 | 06 | Gao, Bird, Barr, "To Type or Not to Type", ICSE 2017, ~15% | **CONFIRMED** | https://earlbarr.com/publications/typestudy.pdf — abstract: Flow 0.30 và TypeScript 2.0 đều phát hiện 15% bug public; thân bài: khoảng tin cậy [11.5%, 18.5%], mean 15%. Crossref DOI 10.1109/ICSE.2017.75: 2017, ICSE lần 39, 3 tác giả đúng. |
| 9a | 03 | Jarzynski & Olano, "Hash Functions for GPU Rendering", JCGT 9(3) 2020; `pcg3d` được khuyến nghị | **CONFIRMED** | https://www.jcgt.org/published/0009/03/02/paper.pdf — header "Journal of Computer Graphics Techniques Vol. 9, No. 3, 2020"; phần kết quả nói `pcg3d` và `pcg4d` nằm trên Pareto frontier và là lựa chọn mặc định tốt (cho 3D/4D input); §6.1 "PCG3D and PCG4D". Listing `pcg3d` trong paper **khớp từng dòng** với GLSL ở 03 R1 (hằng số 1664525u, 1013904223u, shift 16). |
| 9b | 03 | McEwan, Sheets, Richardson, Gustavson, "Efficient computational noise in GLSL", J. Graphics Tools 2012; repo `stegu/webgl-noise` (MIT) | **CONFIRMED** | Crossref (search): DOI 10.1080/2151237X.2012.649621, JGT 16(2), 06/2012, đúng 4 tác giả. https://github.com/stegu/webgl-noise — README ghi license MIT, trỏ tới đúng DOI trên (bài JGT in 06/2012), yêu cầu `precision highp float`. README không ghi tên 4 tác giả/tiêu đề; phần đó lấy từ Crossref. |
| 10a | 04 | van Wijk & Nuij, InfoVis 2003: ρ ≈ 1,42, V ≈ 0,9, 26 người | **CONFIRMED** | https://vanwijk.win.tue.nl/zoompan.pdf — phần user experiment: 26 người dùng; V trung bình 0.90 (SD 0.43); ρ trung bình 1.42 (SD 0.47). 1,42 là giá trị trung bình thực nghiệm (≈ √2), không phải hằng số suy ra từ lý thuyết. |
| 10b | 04 | `d3.interpolateZoom` cài đúng paper, ρ mặc định √2, có `duration` | **CONFIRMED** | https://d3js.org/d3-interpolate/zoom — nêu tên paper và hai tác giả; curvature mặc định sqrt(2); interpolator có thuộc tính `duration` (ms khuyến nghị). |
| 10c | 04 | Robertson et al., "Effectiveness of Animation in Trend Visualization", TVCG/InfoVis 2008 | **CONFIRMED** (metadata) | Crossref: DOI 10.1109/TVCG.2008.125, IEEE TVCG 14(6), 11/2008, tác giả Robertson, Fernandez, Fisher, Lee, Stasko. Nội dung abstract không kiểm lại trong phiên này. |
| 10d | 04 | Wettel, Lanza, Robbes, ICSE 2011: +24% correctness / −12% thời gian | **CONFIRMED ở nguồn thứ cấp của tác giả; paper gốc COULD NOT VERIFY** | https://wettel.github.io/codecity-experiment.html — trang tác giả ghi lời giải đúng hơn 24% và nhanh hơn 12%. Crossref DOI 10.1145/1985793.1985868: 2011, ICSE lần 33, đúng 3 tác giả. PDF paper (inf.usi.ch) trả 403; Semantic Scholar API lỗi kết nối. Báo cáo 04 đã tự ghi chú đúng mức này. |
| 11a | 02 | three.js có option `reversedDepthBuffer` | **CONFIRMED** | https://threejs.org/docs/pages/WebGLRenderer.html — option constructor, mặc định `false`, cần extension `EXT_clip_control`; `logarithmicDepthBuffer` dùng `gl_FragDepth` (mất Early Fragment Test) và bị bỏ qua khi reversed depth bật. Khớp 02 R5. Mốc "≥ r179" (đổi tên ở r178→179): **không kiểm** (chưa mở Migration Guide). |
| 11b | 02 | r183 / 0.186.1 là release có thật | **CONFIRMED** | https://registry.npmjs.org/three/0.186.1, `/0.183.0`, `/0.179.0` đều trả HTTP 200; `latest` = 0.188.0. Hệ quả: 0.186.1 không còn là bản mới nhất. Nội dung hai bài forum (số đo 2.2× CPU, 5.2× first frame) **không kiểm**. |
| 11c | 02/05 | R3F `frameloop="demand"`; drei `PerformanceMonitor` | **CONFIRMED** | https://r3f.docs.pmnd.rs/advanced/scaling-performance — hướng dẫn đặt prop `frameloop` thành `demand`; draw call: tối đa 1000, tối ưu là vài trăm trở xuống; có nhắc `PerformanceMonitor`. https://drei.docs.pmnd.rs/performances/performance-monitor — có `onIncline`, `onDecline`, `onFallback`, `flipflops`; ví dụ dùng dpr khởi đầu 1.5. |
| 11d | 02 | `WebGPURenderer` bắt buộc dùng TSL node material thay cho GLSL `ShaderMaterial` | **COULD NOT VERIFY** | https://threejs.org/docs/pages/WebGPURenderer.html không nói gì về material được hỗ trợ; https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language không có câu nào nói `ShaderMaterial` không được hỗ trợ; trang manual WebGPURenderer trả 404 ở hai URL đã thử. Báo cáo 02 cũng chỉ ghi "có thể phải port sang TSL (Chưa xác minh được mức độ)". |
| 12 | 01–06 | CORE rank từ portal.core.edu.au | **COULD NOT VERIFY — portal không truy cập được** | https://portal.core.edu.au/conf-ranks/ và URL search `?search=ICSE&by=acronym&source=CORE2023` đều trả **HTTP 403** cho công cụ fetch. Không tra được rank nào cho ICSE, VLDB, SIGMOD, NSDI, OSDI, CHI, IEEE VIS, SIGGRAPH, ASE, SANER, HotOS. Một lần thử bằng `curl` với User-Agent trình duyệt đã bị hệ thống quyền chặn và không được thực hiện lại. |

### Ghi chú cho mục 12 (độ tin cậy của cột CORE trong 6 báo cáo)

- Kết quả 403 ở đây khớp với báo cáo 04 (403) và **không tái lập được** điều mà 01, 02, 03, 05, 06 nói là đã đọc từ portal. Không thể kết luận các báo cáo đó sai (có thể khác công cụ/thời điểm), nhưng toàn bộ cột CORE hiện **chưa được kiểm chứng độc lập**.
- Các báo cáo tự mâu thuẫn về **bộ dữ liệu**: 01, 02, 05, 06 ghi "CORE2023"; 03 ghi "ICORE2026".
- Trong số venue được yêu cầu, không báo cáo nào đưa rank cho SIGMOD và OSDI. Giá trị các báo cáo tự khai (chưa kiểm): ICSE A* (01, 05, 06); VLDB A* (01); NSDI "National: USA" (01, 05); CHI A* (03) nhưng 05 ghi "không tìm thấy"; IEEE VIS A (02, 03, 05); SIGGRAPH A* (02, 03); ASE A* (06); SANER A (01); HotOS A (01, 06).

---

## B. Reference integrity sweep (DOI)

**Phạm vi:** toàn bộ **124 DOI duy nhất** trong 6 file (không lấy mẫu). 119 DOI tra qua `https://api.crossref.org/works/<doi>`; 1 DOI có dấu ngoặc (Vogel 1979) tra lại riêng qua Crossref; 4 DOI không thuộc Crossref (3 arXiv/DataCite, 1 Eurographics) kiểm qua `doi.org` + arXiv API.
**So khớp tự động:** họ tác giả đầu, năm, và ≥70% từ khoá của title so với dòng reference trong báo cáo; các dòng lệch được xem lại bằng mắt. Báo cáo 05 dùng định dạng nhiều dòng nên 11 DOI của nó được so bằng mắt.
**Giới hạn:** chỉ kiểm title / tác giả đầu / năm. Không kiểm danh sách đồng tác giả, số trang, citation count, hay nội dung paper.

### B1. DOI không resolve

**0.** Mọi DOI đều resolve. 4 DOI trả 404 ở Crossref nhưng resolve ở doi.org (không phải lỗi):

| DOI | Đích | Khớp báo cáo |
|---|---|---|
| 10.48550/arXiv.1810.09477 (06 #5) | arxiv.org/abs/1810.09477 — "Monorepos: A Multivocal Literature Review", Brito, Terra, Valente, 2018 | Khớp |
| 10.48550/arXiv.2003.03423 (06 #25) | arxiv.org/abs/2003.03423 — "Serverless in the Wild…", Shahrad et al., 2020 | Khớp (DOI là của bản arXiv, không phải bản USENIX ATC) |
| 10.48550/arXiv.2201.02089 (05 #14) | arxiv.org/abs/2201.02089 — Viotti & Kinderkhedia, 2022 | Khớp |
| 10.2312/EGGH/HPG12/033-037 (02 #19) | diglib.eg.org handle (HTTP 200) | Resolve; metadata không kiểm |

### B2. Mismatch (6)

| # | File / ref | DOI | Báo cáo ghi | Crossref trả | Mức độ |
|---|---|---|---|---|---|
| 1 | 02 #1 (Clark) | 10.1145/280811.280921 | 1976, CACM | 1998, tuyển tập "Seminal graphics" (bản in lại) | **Sai DOI.** DOI gốc 10.1145/360349.360354 resolve đúng: 1976, Communications of the ACM, Clark. Báo cáo 02 (dòng 104) nói DOI này "không có trong S2" — nó có trong Crossref. |
| 2 | 04 #5 (Dwyer, Marriott, Stuckey) | 10.1007/11618058_15 | 2005 | 2006 (LNCS) | Lệch năm: hội nghị GD 2005, proceedings in 2006 |
| 3 | 04 #9 (Gansner, Koren, North) | 10.1007/978-3-540-31843-9_25 | 2004 | 2005 (LNCS) | Lệch năm: GD 2004, in 2005 |
| 4 | 04 #14 (Brandes & Mader) | 10.1007/978-3-642-25878-7_11 | 2011 | 2012 (LNCS) | Lệch năm: GD 2011, in 2012 |
| 5 | 04 #15 (Beck et al.) | 10.1111/cgf.12791 | 2017 | 2016 | Lệch năm: online 2016, số tạp chí 2017 |
| 6 | 06 #8 (Mo et al.) | 10.1109/TSE.2019.2910856 | 2019 | 2021 | Lệch năm: early access 2019, số tạp chí 2021 |

Chỉ #1 là sai định danh; #2–#6 là khác quy ước năm (hội nghị / online so với năm in) — cùng một paper.

### B3. Không tính là mismatch nhưng cần biết

- 02 #15 (10.1109/CW.2005.94): Crossref cũng ghi họ tác giả là "Thome". Không phân xử được "Thome" hay "Thorne" từ Crossref; báo cáo 02 đã gắn cờ đúng.
- 02 #23 (10.1145/2980179.2982439): Crossref ghi title chỉ là "GST"; phần phụ đề trong báo cáo không kiểm được qua Crossref.
- 05 #8 (10.1145/3231935): Crossref ghi title chỉ là "Brotli", năm 2018; báo cáo 05 đã tự ghi chú phụ đề lấy từ kiến thức chung.
- 3 DOI IEEE cũ (10.1109/INFVIS.2003.1249004, 10.1109/INFVIS.2005.1532128, 10.1109/VISUAL.1996.568118): Crossref không có trường năm; năm nằm trong tên proceedings và khớp báo cáo.
- 04 dòng 98 (10.1109/TVCG.2008.59): báo cáo ghi "API trả null, không dùng"; Crossref resolve bình thường: Elmqvist & Tsigas, "A Taxonomy of 3D Occlusion Management for Visualization", TVCG 2008. Tức là reference này **kiểm được**, trái với ghi chú của 04.
- Reference không có DOI (USENIX NSDI/ATC, blog, docs, sách GPU Gems, Teschner 2003…) nằm ngoài sweep này.

---

## C. Mâu thuẫn nội bộ giữa các báo cáo (chỉ liệt kê, không phân xử)

### C1. Layout thiên hà

1. **Thuật toán:** 03 R4 dùng log-spiral arm + bán kính exponential, vị trí là hàm thuần của `(repoId, userId)`, Vogel chỉ cho core hoặc user < ~8 repo. 04 R1 dùng Vogel spiral append-only cho **mọi** planet và nói rõ hình dạng là đĩa hướng dương, nhánh xoắn chỉ là trang trí shader/particle.
2. **Khoá thứ tự:** 03 sắp theo `repoId` tăng dần; 04 sắp theo `(created_at, id)`.
3. **Chống chồng lấn:** 03 re-hash với `attempt + 1` (tối đa k lần), nói O(N²) đủ dùng; 04 đẩy planet n ra ngoài theo bán kính, dùng spatial hash grid.
4. **Seed:** 03 và 04 lấy từ GitHub **user ID** (04 nêu lý do: login đổi được); 05 §4.7 ghi seed = hash của **username**.
5. **File / chữ ký:** 03 `generators/galaxy.ts: planetPosition(seed, galaxyParams)` + `algorithms/layout.ts: resolveOverlaps()`; 04 `algorithms/layout.ts: layoutGalaxy(repos, seed: string): PlanetPosition[]`; 05 `packages/galaxy-engine/src/layout.ts: layout(data, seed) → Float32Array`; 06 `generateGalaxy(input, seed) → SceneDescription`.
6. **Vị trí có phụ thuộc stars không:** trong 04 R1, bán kính quỹ đạo cộng dồn `A_n = A_{n-1} + (k·ρ_n)²` với `ρ_n` lấy từ stars, nên stars đổi thì mọi planet phía sau dịch chuyển — trái với 04 R5 ("planet không bao giờ đổi chỗ") và với 03 (vị trí không phụ thuộc stars).
7. **Bất biến hoán vị:** 06 R5 đề xuất property "đảo thứ tự input không đổi layout"; chỉ đúng nếu layout tự sort (03, 04 có sort nhưng theo hai khoá khác nhau).

### C2. PRNG / hash

8. 03 R1: một hàm duy nhất `pcg3d` ở `generators/seed.ts` (seed là cặp u32). 04 R1: `algorithms/prng.ts: seededRandom(seed)` với seed kiểu `string`. 04 R3 còn dùng LCG nội bộ của d3-force.

### C3. Ranh giới package

9. 06 R7: `galaxy-engine` chỉ được phụ thuộc `galaxy-schema`; chuyển `shaders/` và `renderers/` sang `apps/web`. 02 R1/R4/R6 và 03 R1–R3 đặt mọi file renderer/shader trong `packages/galaxy-engine/{renderers,shaders}`; 05 §4.2 viết lint rule cho phép import `three` trong `packages/galaxy-engine`.
10. 06 R7 cấm dependency ngoài trong engine; 04 R2 đặt `d3-interpolate` trong `galaxy-engine/physics/cameraPath.ts`, 04 R3 đặt `d3-force-3d` trong `galaxy-engine/physics/networkLayout.ts`.
11. 06 R7: cache là tham số inject, implementation Upstash ở `apps/web`, `client.ts` nhận token qua tham số. 01 R3: `packages/github-sdk/cache.ts` tự gọi Redis (`SET NX EX`) và dùng `after()` của `next/server` ngay trong SDK.
12. Cấu trúc thư mục: 05 và 06 dùng `packages/*/src/...`; 01–04 không có `src/`. Tên package: 06 ghi `@gitgalaxy/engine`, các báo cáo khác ghi `packages/galaxy-engine`.
13. Route trang: 05 dùng `app/galaxy/[username]/page.tsx`; 06 R4 viết E2E mở `/u/<fixture>`.
14. Timeline: 01 `generators/timeline.ts: buildTimeline(repos, starHistories)`; 04 `algorithms/timeline.ts: snapshotAt(repos, t)`.

### C4. Caching

15. **TTL CDN:** 01 R1 `s-maxage=300, stale-while-revalidate=86400, stale-if-error=604800`; 05 §4.1 `s-maxage=3600, stale-while-revalidate=86400`, không có `stale-if-error`.
16. **Cơ chế cache dữ liệu:** 01 R3 tự viết `getOrRevalidate` (XFetch + Redis); 05 §4.2 dùng `'use cache'` + `cacheLife` (Cache Components); 06 R8 Redis với key `gg:v{SCHEMA_VERSION}:galaxy:{login}`. Ba lớp này chưa được nối với nhau; 05 tự ghi tương tác `Cache-Control` thủ công với Cache Components là "Chưa xác minh được".
17. **Cache key:** 06 dùng `{login}` có version; 01 không nêu version trong key. 01 và 05 chuẩn hoá username lowercase; 04 nói login đổi được nên không dùng làm seed.
18. **Vị trí rate limit:** sơ đồ 01 đặt `enforceRateLimit` trước cache (bước 5 mới nêu phương án "chỉ khi MISS"); 06 R9 chỉ rate limit trên đường cache-miss.

### C5. Camera và chuyển động

19. 04 R2: fly-to bằng `d3.interpolateZoom` + **GSAP** tween. 05 §4.2 bước 5: **bỏ GSAP**, dùng lerp/damp trong `useFrame`. (04 cũng lập luận lerp tuyến tính cho kết quả kém.)
20. `prefers-reduced-motion`: 04 thay fly bằng cross-fade; 05 §4.6 dùng "cut".
21. Quỹ đạo: 02 R1 cập nhật `instanceMatrix` mỗi frame cho orbit từng planet và có `OrbitLines`; 03 R4 bước 5 chỉ xoay cả thiên hà như rigid body.

### C6. LOD và shader

22. 02 R6: 2 mức LOD (instanced icosphere + `HeroPlanet` khi focus). 03 R2/R3: 3 mức far/mid/near (0 / 2 / 4–5 octave), shell khí quyển cho near/mid.
23. 02 R1: một `ShaderMaterial` chung cho mọi planet. 03 R3: thêm một draw call instanced riêng cho atmosphere shell (BackSide, additive).

### C7. Time Machine

24. 01 R6 tầng 2: đường cong star thật từ `/stargazers/history` cho top-N repo. 04 R5: API GitHub không cho stars-over-time rẻ, MVP chỉ dùng `created_at`/`pushed_at`. 06 R10: thử phương án suy từ lịch sử GitHub, không lưu snapshot.

### C8. Khác

25. Web Worker: 04 R3 chạy simulation trong Worker ngay từ đầu (Phase 3); 02 và 05 chỉ thêm Worker khi đo được > 50 ms.
26. CORE: xem ghi chú mục A12 (CORE2023 so với ICORE2026; 403 so với "đã đọc"; CHI A* ở 03 nhưng "không tìm thấy" ở 05).

---

## Corrections required

| # | File | Claim | Correction |
|---|---|---|---|
| 1 | 02-rendering-performance.md, ref #1 và dòng 104 | DOI của Clark 1976 là 10.1145/280811.280921; DOI 10.1145/360349.360354 không tra được | Dùng DOI gốc **10.1145/360349.360354** (Crossref: CACM, 1976). DOI đang ghi là bản in lại năm 1998 trong "Seminal graphics". |
| 2 | 04-layout-visualization.md, ref #5, #9, #14, #15 | Năm 2005 / 2004 / 2011 / 2017 | Crossref ghi 2006 / 2005 / 2012 / 2016. Chọn một quy ước (năm hội nghị hay năm xuất bản) và ghi rõ. |
| 3 | 06-architecture-ops.md, ref #8 | Mo et al., IEEE TSE, 2019 | Crossref ghi năm xuất bản 2021 (early access 2019). |
| 4 | 04-layout-visualization.md, dòng 98 | DOI 10.1109/TVCG.2008.59 "API trả null, không xác minh được" | DOI resolve trên Crossref: Elmqvist & Tsigas, "A Taxonomy of 3D Occlusion Management for Visualization", TVCG 2008. |
| 5 | 01-github-data-layer.md, dòng 96 (verification log) | "304 không tính limit" | Thêm điều kiện: chỉ khi request có `Authorization` hợp lệ (đã đúng ở bảng M1.2). |
| 6 | 01-github-data-layer.md, ref #18 | URL `github.blog/engineering/...` | URL hiện 301 sang `blog.github.com/engineering/...`. Bài blog không nêu path endpoint mới; path chỉ có trong docs REST. |
| 7 | 01, 02, 03, 05, 06 — cột CORE | Rank "đã tra từ portal.core.edu.au" | Chưa tái lập được (portal trả 403). Đánh dấu "chưa kiểm chứng độc lập" và thống nhất tên bộ dữ liệu (CORE2023 hay ICORE2026). |
| 8 | 02-rendering-performance.md | Pin three.js theo benchmark 0.186.1 | 0.186.1 có thật nhưng `latest` trên npm là 0.188.0; ghi rõ version sẽ pin. Mốc "≥ r179" cho `reversedDepthBuffer` chưa được kiểm. |
| 9 | 04-layout-visualization.md, R1 so với R5 | "Planet cũ không bao giờ đổi chỗ" | Công thức `A_n` phụ thuộc bán kính lấy từ stars nên vị trí đổi khi stars đổi. Cần sửa công thức hoặc sửa claim (xem C1.6). |
| 10 | 05-web-delivery.md §4.7 | Seed = hash của username | Mâu thuẫn với 03/04 (user ID). Phải chọn một (xem C1.4). |
| 11 | 03 / 04 / 05 / 06 | Thuật toán layout, khoá sort, file và chữ ký hàm | Chưa thống nhất (C1.1–C1.5). Cần một quyết định duy nhất trước khi code. |
| 12 | 02 / 03 / 05 so với 06 | Vị trí `shaders/`, `renderers/` và dependency của `galaxy-engine` | Chưa thống nhất (C3.9–C3.11). |
| 13 | 01 so với 05 | TTL `s-maxage` (300 so với 3600) và `stale-if-error` | Chưa thống nhất (C4.15). |
| 14 | 04 so với 05 | GSAP cho camera fly-to | Chưa thống nhất (C5.19). |

### Chưa kiểm trong phiên này

- Nội dung hai bài forum three.js (số đo r183, benchmark instancing 0.186.1).
- Mốc r178→r179 đổi tên `reversedDepthBuffer`.
- Paper gốc của Wettel et al. (chỉ có trang tác giả) và abstract của Robertson et al.
- Mọi citation count (Semantic Scholar) trong 6 báo cáo.
- Các claim khác trong "Recommended methods" không thuộc danh sách A (ví dụ số liệu NSDI '13, AWS jitter, Cloudflare 0,003%, Romano ICSE '21, giới hạn Upstash/Vercel Hobby).
- Reference không có DOI.
