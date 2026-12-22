# 02 — Rendering performance & scalability (browser, real-time)

> Phạm vi: `packages/galaxy-engine/renderers`, `packages/galaxy-engine/shaders`, R3F scene trong `apps/web/components`.
> Ngày research: 2026-12-22. Repo đang trống (greenfield) nên mọi "Expected benefit" không trích từ nguồn đều ghi rõ **Estimated impact**.
> Quy ước: trường nào không kiểm chứng được từ trang nguồn ghi nguyên văn **"Chưa xác minh được"**. Citation count lấy từ Semantic Scholar Graph API (S2) ngày 2026-12-22. CORE rank lấy từ portal.core.edu.au (CORE2023) ngày 2026-12-22; CORE portal chỉ xếp hạng conference, nên journal ghi "N/A (journal)".

---

## 1. Problems

| # | Vấn đề | KPI liên quan | Nút thắt thực tế |
|---|---|---|---|
| P1 | 1,000+ planets + moons + orbits + starfield ở 60 FPS | 60 FPS desktop, 1000+ planets/scene | Số draw call (CPU-bound) và fill-rate của fragment shader (GPU-bound trên mobile), không phải số triangle |
| P2 | WebGL2 hay WebGPU | $0 hosting, mobile support, MVP 30 ngày | Độ chín của three.js `WebGPURenderer`, độ phủ browser, shader viết bằng GLSL theo spec |
| P3 | Depth precision khi zoom từ galaxy xuống 1 planet | Zoom mượt, không z-fighting | Tỉ lệ far/near và float32 ở toạ độ lớn |
| P4 | Picking (hover/click) giữa hàng nghìn object | Tương tác mượt | Raycast mặc định duyệt triangle từng instance trên main thread |
| P5 | Adaptive quality trên GPU yếu/mobile | Mobile support + 2D fallback | Fill-rate theo DPR, render liên tục khi scene đứng yên, GC, main-thread jank |

Nhận định xuyên suốt (có số đo ở mục 3): với instancing, 1,000 planets là workload **nhỏ**. Benchmark cộng đồng tháng 10/2026 đo 10,000 instance × 6,056 triangle vẫn chạm trần 60 FPS trên desktop GPU mạnh. Vì vậy phần lớn kỹ thuật "nặng đô" (GPU-driven pipeline, occlusion culling, BVH, WebGPU, OffscreenCanvas) **không được khuyến nghị cho MVP**.

---

## 2. Candidate methods

Thang điểm: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance improvement 15 · Compatibility 15 · Implementation complexity 10 (đơn giản = cao) · Maintenance cost 5 (thấp = cao). Tier: S 90–100, A 80–89, B 70–79, C < 70. Chỉ khuyến nghị S/A.

Cột "Measured gain" chỉ ghi số có trong nguồn; không có thì ghi "Không có số trong nguồn".

### P1 — Draw-call reduction, LOD, culling

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **GPU instancing (`THREE.InstancedMesh`)** | Carucci, "Inside Geometry Instancing"; three.js docs `InstancedMesh`; R3F "Scaling performance" | GPU Gems 2 ch.3 (sách); official docs | 2005 | N/A (book chapter) | Chưa xác minh được | GPU Gems 2: CPU chỉ submit được ~1,000–4,000 batch/frame ở 30 FPS (dẫn Wloka 2003). R3F docs: draw call "no more than 1000 as the very maximum, and optimally a few hundred or less". Benchmark three.js 0.186.1 (10/2026): 10k instance × 6,056 tri = 59.99 FPS (chạm vsync), 100k = ~20.2 FPS | Thấp | Có (core three.js) | **93** | **S** |
| **Point sprites (`THREE.Points`) cho starfield / planet rất xa** | three.js docs `Points`; MDN WebGL best practices (batching); khái niệm impostor của Maciel & Shirley | Official docs; I3D | 1995 (paper) | I3D: B | 390 | MDN: "If you have 1000 sprites to paint, try to do it as a single drawArrays()" — không có số FPS | Thấp | Có | **85** | **A** |
| **Discrete LOD 2 mức: instanced low-poly + 1 "hero planet" high-detail khi focus** | Clark 1976; Luebke 2001 (survey); three.js `LOD`; drei `<Detailed />` | CACM; IEEE CG&A | 1976 / 2001 | N/A (journal) | 839 / 425 | Không có số trong nguồn áp dụng được cho WebGL | Thấp | Có | **82** | **A** |
| **Shader LOD (giảm noise octave theo kích thước trên màn hình)** | Luebke 2001 (khung LOD); không có paper riêng cho WebGL | IEEE CG&A | 2001 | N/A (journal) | 425 | Không có số trong nguồn | Trung bình | Có (tự viết GLSL) | **76** | B |
| Impostor / textured clusters | Maciel & Shirley, "Visual navigation of large environments using textured clusters" | I3D 1995 | 1995 | B | 390 | Chưa xác minh được (không đọc được full text) | Trung bình–cao | Một phần | 72 | B |
| Billboard clouds | Décoret, Durand, Sillion, Dorsey | ACM TOG (S2 ghi venue TOG) | 2003 | N/A (journal); SIGGRAPH: A* | 238 | Chưa xác minh được | Cao (cần offline simplification) | Không (trên three.js) | 58 | C |
| `THREE.BatchedMesh` (multi-draw) | three.js docs `BatchedMesh` | Official docs | r159+ | N/A | N/A | Benchmark 10/2026: counter render call ở 1k object = 1 (WebGL) nhưng **1,001** trên WebGPU backend | Trung bình | Có, nhưng dành cho *geometry khác nhau* | 72 | B |
| Merged static geometry (cho orbit lines) | MDN WebGL best practices (batching) | Official docs | — | N/A | N/A | Không có số trong nguồn | Thấp | Có | **81** | **A** (chỉ cho orbit tĩnh) |
| GPU-driven rendering pipeline | Haar & Aaltonen, "GPU-Driven Rendering Pipelines" | SIGGRAPH 2015 course "Advances in Real-Time Rendering" (không peer-review) | 2015 | SIGGRAPH: A* (course, không phải technical paper) | N/A | Abstract: "hundreds of thousands of independent objects ... at 60 FPS" (console/PC, không phải web) | Rất cao (cần indirect draw + compute) | Không trên WebGL2 | 55 | C |
| Hierarchical frustum culling | Assarsson & Möller, "Optimized View Frustum Culling Algorithms for Bounding Boxes" | J. Graphics Tools | 2000 | N/A (journal) | 204 | Chưa xác minh được | three.js đã có sẵn per-object; per-instance phải tự viết | Có (built-in) | 74 | B |
| Occlusion culling (CHC / CHC++) | Bittner et al. 2004; Mattausch et al. 2008 | Computer Graphics Forum | 2004 / 2008 | N/A (journal) | 224 / 98 | Chưa xác minh được | Cao | Không | 48 | C |

Lý do xếp hạng thấp: scene không gian thưa, gần như không có occluder → occlusion culling không có gì để cull. GPU-driven pipeline và billboard clouds giải bài toán 10^5–10^6 object với mesh đa dạng, không phải 10^3 sphere giống nhau.

### P2 — WebGL2 vs WebGPU

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **WebGL2 + `THREE.WebGLRenderer` (mặc định của R3F)** | R3F Canvas docs; three.js docs; số đo forum r183; benchmark 10/2026 | Official docs + số đo cộng đồng (không peer-review) | 2026 | N/A | N/A | r183, 4,000 mesh riêng lẻ, RTX 4090 Laptop, Chrome 148: CPU render 4.5 ms (WebGL) vs 9.7 ms (WebGPU backend) vs 10.3 ms (`forceWebGL`); first frame 32 ms vs 167 ms vs 344 ms. Với instancing: FPS bằng nhau (59.99 / 59.99 / 59.99 ở 1k và 10k; 20.26 / 20.15 / 20.24 ở 100k) | Thấp | Có | **91** | **S** |
| three.js `WebGPURenderer` (auto fallback WebGL2) | three.js docs `WebGPURenderer`; web.dev 2025-11-25 | Official docs | 2025–2026 | N/A | N/A | Như trên: chậm hơn ~2.2× CPU ở scene nhiều mesh, ngang bằng ở scene instanced | Trung bình–cao (init async; GLSL theo spec phải viết lại — xem Verification log) | Một phần | 64 | C |
| Raw WebGPU API | Usta 2024 (ISPRS Archives, peer-reviewed); Chickerur et al. 2024 (Procedia CS) | ISPRS Archives XLVIII-4/W9; Procedia Computer Science | 2024 | Chưa xác minh được | 7 / 25 | Usta: "WebGPU performs 2.5x-3x better performance than WebGL" khi **không dùng kỹ thuật tối ưu nào và không dùng thư viện** (1–3,000 object, pure API). Cùng paper: THREE.js WebGPU r154 = 3.2 ms nhưng r156 = 6.7 ms cho cùng dữ liệu → "not sufficiently optimized" | Rất cao (bỏ three.js/R3F) | Không phù hợp stack | 45 | C |

Kết luận P2: **không khuyến nghị WebGPU cho MVP.** Bằng chứng ủng hộ WebGPU (Usta 2024) đo trường hợp *không instancing, không thư viện*; đúng trường hợp GitGalaxy sẽ tránh. Khi đã instancing, số đo cho thấy backend không tạo khác biệt, còn `WebGPURenderer` thì tốn CPU hơn và first frame chậm hơn — đi ngược KPI "<1s cached galaxy load".

Browser support (web.dev, 2025-11-25): Chrome/Edge 113+ trên Windows (D3D12), macOS, ChromeOS; Chrome 121+ trên Android 12+ với GPU Qualcomm/ARM; Firefox 141 trên Windows, Firefox 145 trên macOS Tahoe 26 ARM64; Safari 26 (macOS/iOS/iPadOS/visionOS 26). Linux (Chromium), và Linux/Android/Intel Mac (Firefox) ghi "in progress". Trạng thái tại đúng tháng 12/2026 của các mục "in progress": **Chưa xác minh được**. W3C WebGPU spec: Candidate Recommendation Draft, 16 November 2026 (chưa phải Recommendation).

### P3 — Depth precision & scale range

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Giới hạn scale theo thiết kế + near/far động theo khoảng cách camera** | Reed, "Depth Precision Visualized" (NVIDIA Developer); Upchurch & Desbrun 2012 | NVIDIA dev article; J. Graphics Tools | 2012 | N/A (journal) | 8 | Reed (near 0.1, far 10K, float32, standard projection): 45% depth không phân biệt được, 18% bị đảo thứ tự — cho thấy near plane là biến quyết định | Thấp | Có | **86** | **A** |
| **Reversed-Z (`reversedDepthBuffer: true`)** | Lapidous & Jiao 1999; Reed; three.js docs `WebGLRenderer` | Workshop on Graphics Hardware; NVIDIA; official docs | 1999 | Chưa xác minh được | 27 | Reed: reversed-Z + float32 = 0% indistinguishable, 0% swapped; reversed-Z + int24 = 76% indistinguishable. three.js docs: "more faster and accurate version than logarithmic depth buffer". Cần `EXT_clip_control`: 94.95% thiết bị WebGL2 (Android 70.66%, Samsung Internet 1.28%) theo web3dsurvey | Thấp (1 flag) | Có từ r179 (tên tham số đổi ở r179); fallback về depth thường | **83** | **A** |
| Logarithmic depth buffer (`logarithmicDepthBuffer: true`) | three.js docs; Cozzi & Ring, *3D Engine Design for Virtual Globes* | Official docs; sách (CRC Press) | 2011 | N/A (book) | 96 | Không có số. three.js docs cảnh báo: dùng `gl_FragDepth` → "disables the Early Fragment Test optimization and can cause a decrease in performance" | Thấp (1 flag) | Có | 72 | B |
| Floating origin / camera-relative rendering | Thorne, "Using a floating origin to improve fidelity and performance of large, distributed virtual worlds"; Cozzi & Ring 2011 | Int. Conf. on Cyberworlds | 2005 | C | 16 | Chưa xác minh được (không đọc được full text) | Trung bình | Có (pattern phổ biến) | 75 | B |

Vì GitGalaxy là scene cách điệu (không phải tỉ lệ thiên văn thật), cách rẻ nhất là **không tạo ra vấn đề**: giữ toàn bộ galaxy trong khoảng ~10^3–10^4 unit, planet ~1 unit. Floating origin chỉ cần khi có cluster view (Organization = cụm thiên hà) đẩy toạ độ vượt ~10^5.

### P4 — Picking

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Analytic ray–sphere trên mảng instance (override `raycast`), throttle theo frame** | three.js manual "Picking" (nêu chi phí raycast theo triangle); hình học cơ bản | Official docs | — | N/A | N/A | Manual: "If your scene has 1000 objects and each object has 1000 triangles then 1 million triangles will need to be checked" — ray–sphere bỏ hẳn bước triangle. Không có số ms trong nguồn | Thấp (~20 dòng) | Có | **87** | **A** |
| BVH raycasting (`three-mesh-bvh`) | Meister et al. 2021 (survey); Wald 2007; Karras 2012; MacDonald & Booth 1990 (SAH); repo `gkjohnson/three-mesh-bvh` | CGF; IEEE Symp. Interactive Ray Tracing; HPG; The Visual Computer | 2021 / 2007 / 2012 / 1990 | N/A (journal) / Chưa xác minh được / không có trong CORE2023 / N/A (journal) | 144 / 277 / 308 / 398 | README: "Casting 500 rays against an 80,000 polygon model at 60fps!" (cho triangle mesh lớn, không phải nhiều sphere) | Trung bình (thêm dependency) | Có (MIT, 3.7k stars) | 78 | B |
| GPU color picking (item buffer, render 1×1 pixel) | three.js manual "Picking"; Weghorst, Hooper & Greenberg 1984 (item buffer) | Official docs; ACM TOG | 1984 | N/A (journal) | 419 | Manual: "Every object has to be drawn twice"; tốc độ "it really depends" — không có số | Trung bình–cao (scene thứ 2, render target, ID shader) | Có | 74 | B |
| Spatial hashing (uniform grid) | Teschner et al., "Optimized Spatial Hashing for Collision Detection of Deformable Objects" | VMV 2003 | 2003 | không có trong CORE2023 | 659 | Chưa xác minh được | Trung bình | Tự viết | 64 | C |

Ở n = 1,000–5,000 sphere, brute-force O(n) ray–sphere mỗi frame là vài nghìn phép nhân — **Estimated impact:** dưới 0.1 ms. Cấu trúc tăng tốc (BVH, hash) chỉ đáng khi n ≥ ~10^5 hoặc khi pick trên triangle mesh.

### P5 — Adaptive quality, mobile, main thread

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **On-demand rendering (`frameloop="demand"` + `invalidate()`)** | R3F "Scaling performance" | Official docs | — | N/A | N/A | Không có số; docs: "render frames whenever it detects prop changes" | Thấp | Có | **88** | **A** |
| **Frame-time governor + dynamic resolution (`<PerformanceMonitor>` → `dpr`)** | drei `PerformanceMonitor`, `AdaptiveDpr`; MDN WebGL best practices | Official docs | — | N/A | N/A | MDN: "A common (and easy) way to trade off quality for speed is rendering into a smaller back buffer, and upscaling the result" — không có số | Thấp | Có | **87** | **A** |
| **Procedural shaders thay cho texture** | MDN WebGL best practices (chi phí VRAM/mipmap) | Official docs | — | N/A | N/A | Không có số. MDN: mipmap "+33% memory"; procedural = 0 byte texture | Trung bình (viết GLSL) | Có | **82** | **A** |
| **Zero-allocation frame loop (typed array cấp phát trước, mutate qua ref)** | R3F "Pitfalls" | Official docs | — | N/A | N/A | Không có số; docs: "Try to avoid creating too much effort for the garbage collector, re-pool objects when you can!" | Thấp | Có | **85** | **A** |
| Device capability detection (`detect-gpu`) | repo `pmndrs/detect-gpu` | Open-source lib | — | N/A | N/A | Tier theo FPS benchmark gfxbench; README ghi nguồn dữ liệu "stopped updating in December 2025" | Thấp (thêm dependency) | Có (MIT, 1.2k stars) nhưng dữ liệu đã đóng băng | 71 | B |
| KTX2 / Basis Universal textures | Khronos KTX; three.js `KTX2Loader`; Krajcevski, Pratapa & Manocha, "GST: GPU-decodable supercompressed textures" | Khronos; ACM TOG | 2016 | N/A (journal) | 8 | Khronos: ETC1S "significantly smaller transmission and GPU memory sizes than JPEG and PNG" — không có số trên trang | Trung bình (asset pipeline + WASM transcoder) | Có | 72 | B |
| Web Worker cho galaxy generation/layout | MDN OffscreenCanvas/Workers; R3F docs (`startTransition`) | Official docs | — | N/A | N/A | R3F docs: tạo 510 `TextGeometry` cùng lúc gây "approximately 1.5 seconds of pure jank" trên Apple M1 (ví dụ về main-thread jank, không phải đo worker) | Trung bình | Có | 76 | B |
| OffscreenCanvas rendering trong worker | web.dev "OffscreenCanvas"; MDN | Official docs | — | N/A | N/A | Không có số; MDN: Baseline widely available từ 03/2023 | Cao (không có DOM, phải proxy input event, three.js cần `style.width/height`) | Một phần | 60 | C |

`detect-gpu` bị loại vì dữ liệu benchmark ngừng cập nhật: thiết bị ra sau 12/2025 sẽ không được phân loại đúng. Đo runtime bằng `PerformanceMonitor` trên chính thiết bị người dùng vừa chính xác hơn vừa không thêm dependency.

---

## 3. Verification log

Tất cả truy cập ngày 2026-12-22.

| Nguồn | Đã kiểm chứng (từ trang nguồn) | Chưa xác minh được |
|---|---|---|
| Clark 1976 | Title, author (James H. Clark), year, venue CACM, 839 citations — S2 | S2 trả DOI `10.1145/280811.280921`; DOI `10.1145/360349.360354` không có trong S2. DOI gốc 10.1145/360349.360354 đã được xác minh qua Crossref (xem 07-verification.md) |
| Luebke 2001 (survey) | Title, author, IEEE CG&A, DOI `10.1109/38.920624`, 425 citations — S2 | Full text không đọc |
| Luebke et al., *Level of Detail for 3D Graphics* (sách, 2002) | — | S2 trả về bản ghi sai tác giả → toàn bộ metadata và citation: Chưa xác minh được. Không dùng làm bằng chứng chấm điểm |
| Maciel & Shirley 1995 | Title, authors, I3D, DOI `10.1145/199404.199420`, 390 citations — S2; CORE I3D = B | Số benchmark trong paper |
| Schaufler 1995, "Dynamically Generated Impostors" | — | Không tìm được trên S2 → loại khỏi bảng |
| Décoret et al. 2003 | Title, authors, year, DOI `10.1145/1201775.882326`, 238 citations — S2 (venue ghi ACM TOG) | Việc thuộc proceedings SIGGRAPH 2003; số benchmark |
| Carucci, GPU Gems 2 ch.3 | Title, author, Lionhead Studios, 2005, các số batch/giây — trang NVIDIA | Citation count |
| Haar & Aaltonen, SIGGRAPH 2015 | Title, speakers (Ubisoft), abstract, link slide — advances.realtimerendering.com/s2015 | Trang course chỉ liệt kê 2 speaker; tên Wihlidal thường được gắn kèm: Chưa xác minh được. Không có DOI |
| Assarsson & Möller 2000 | Title, authors, DOI `10.1080/10867651.2000.10487517`, 204 citations — S2 | Số benchmark |
| Bittner et al. 2004 (CHC) / Mattausch et al. 2008 (CHC++) | Title, authors, CGF, DOI `10.1111/j.1467-8659.2004.00793.x` / `10.1111/j.1467-8659.2008.01119.x`, 224 / 98 citations — S2 | Số benchmark |
| Usta 2024 | Title, author, ISPRS Archives XLVIII-4/W9-2024 pp. 377–382, DOI, "peer-reviewed" (ghi ở footer PDF), dataset Table 1, kết luận 2.5×–3×, số r154/r156 — đọc trực tiếp PDF | Phần cứng/browser test (không thấy trong các trang đã đọc); S2 có 7 citations nhưng bản ghi S2 thiếu DOI/venue |
| Chickerur et al. 2024 | Title, authors, Procedia Computer Science, DOI `10.1016/j.procs.2024.03.281`, 25 citations — S2 | ScienceDirect trả 403 → **mọi số đo trong paper: Chưa xác minh được**; không dùng để chấm điểm |
| Paper OpenReview về WebGPU framework chậm hơn WebGL | — | Trang chặn bot → title/authors/venue/số liệu: Chưa xác minh được; không dùng |
| three.js forum, r183 (2026-05-29) | Version, phần cứng, bảng số CPU ms / first frame | Không peer-review; người trả lời không phải maintainer; GitHub issue #30560 chưa đọc |
| three.js forum, instancing benchmark (2026-10-22) | Version 0.186.1, phần cứng (RTX 5070 Ti, Ryzen 9 9950X, Chromium 155), phương pháp, bảng FPS, counter BatchedMesh | Không peer-review; chỉ desktop; chưa đọc raw CSV; không có số frame-time |
| web.dev "WebGPU supported in major browsers" | Ngày 2025-11-25 và danh sách version/OS | Trạng thái Linux / Firefox Android tại 12/2026 |
| W3C WebGPU | Candidate Recommendation Draft, 16 November 2026 | — |
| three.js docs (`WebGLRenderer`, `WebGPURenderer`, `InstancedMesh`, `BatchedMesh`, `LOD`, `Points`, `KTX2Loader`), Migration Guide | Mọi câu trích trong tài liệu này; `reverseDepthBuffer` → `reversedDepthBuffer` ở r178→179; `InstancedMesh.frustumCulled = true` mặc định từ r151; release mới nhất liệt kê: r189 | Trang manual `threejs.org/manual/en/webgpurenderer` trả 404 → câu "`WebGPURenderer` không chạy `ShaderMaterial`/GLSL, phải viết lại bằng TSL" là hiểu biết chung, **Chưa xác minh được** trong phiên này |
| Reed, "Depth Precision Visualized" | Title, các số %, khuyến nghị — trang NVIDIA (trang chỉ ghi tên "Nathan") | Họ tác giả và ngày đăng không hiển thị trên trang |
| Lapidous & Jiao 1999 | Title, authors, Workshop on Graphics Hardware, DOI `10.1145/311534.311579`, 27 citations — S2 | CORE rank; số trong paper |
| Upchurch & Desbrun 2012 | Title, authors, J. Graphics Tools, DOI `10.1080/2151237X.2012.649987`, 8 citations — S2 | Full text |
| Thorne 2005 | Title, Int. Conf. on Cyberworlds, DOI `10.1109/CW.2005.94`, 16 citations — S2; CORE CW = C | S2 ghi tác giả là "C. Thomé" (nhiều khả năng lỗi OCR của "Thorne"): tên tác giả chính xác Chưa xác minh được; số benchmark |
| Cozzi & Ring 2011 | Title, authors, DOI `10.1201/9781439865583`, 96 citations — S2 | Nội dung chương depth/precision không đọc trực tiếp |
| web3dsurvey `EXT_clip_control` (WebGL2) | 94.95% tổng; theo platform và browser | Ngày của bộ dữ liệu |
| Meister et al. 2021 / Wald 2007 / Karras 2012 / MacDonald & Booth 1990 / Karras & Aila 2013 | Title, authors, venue, DOI, citations (144 / 277 / 308 / 398 / 168) — S2 | Số benchmark; CORE của HPG và IEEE RT (tìm trên portal không ra kết quả) |
| Weghorst et al. 1984 | Title, authors, ACM TOG, DOI `10.1145/357332.357335`, 419 citations — S2 | — |
| Hanrahan & Haeberli 1990 | — | Không tìm được trên S2 → loại |
| Teschner et al. 2003 | Title, authors, VMV, 659 citations — S2 | DOI (S2 không có); CORE (không có trong CORE2023) |
| Krajcevski et al. 2016 (GST) | Authors, ACM TOG, 2016, 8 citations, DOI `10.1145/2980179.2982439` — S2 (title S2 ghi "GST") | Số benchmark |
| `gkjohnson/three-mesh-bvh` | MIT, 3.7k stars, câu "500 rays…" — GitHub README | Version mới nhất; hỗ trợ `InstancedMesh` không được README nhắc |
| `pmndrs/detect-gpu` | MIT, 1.2k stars, định nghĩa tier, ghi chú gfxbench ngừng cập nhật 12/2025 — README | — |
| R3F docs (scaling-performance, pitfalls, canvas), drei docs (PerformanceMonitor, AdaptiveDpr, Instances) | Mọi câu trích | — |
| MDN (WebGL best practices, OffscreenCanvas), web.dev OffscreenCanvas, Khronos KTX | Mọi câu trích | Intel "Dynamic Resolution Rendering" (URL 404) → không dùng |
| CORE portal | SIGGRAPH A*, I3D B, IEEE VIS A, EuroVis B, Graphics Interface B, Cyberworlds C | HPG, Web3D, VMV, IEEE RT: không có kết quả trong CORE2023; Workshop on Graphics Hardware: chưa tra |

---

## 4. Recommended methods & repo mapping

Chỉ gồm tier S/A. Thứ tự = thứ tự triển khai.

### R1 — Instancing cho mọi thứ lặp lại (S, 93)

- **Problem:** mỗi `<mesh>` là một draw call; 1,000 planets + moons là vượt ngân sách R3F nêu ("a few hundred or less").
- **Evidence:** GPU Gems 2 ch.3; three.js `InstancedMesh` docs; R3F docs; benchmark 0.186.1 (10k instance vẫn chạm 60 FPS).
- **File:**
  - `packages/galaxy-engine/renderers/PlanetInstances.tsx` — 1 `InstancedMesh` cho toàn bộ planet.
  - `packages/galaxy-engine/renderers/MoonInstances.tsx` — 1 `InstancedMesh` cho moons.
  - `packages/galaxy-engine/renderers/Starfield.tsx` — 1 `THREE.Points`.
  - `packages/galaxy-engine/renderers/OrbitLines.tsx` — 1 `LineSegments` merge sẵn.
  - `packages/galaxy-engine/shaders/planet.vert.glsl`, `planet.frag.glsl`.
- **Steps:**
  1. Geometry dùng chung: `IcosahedronGeometry(1, 3)`; material dùng chung (1 `ShaderMaterial`).
  2. Dữ liệu per-planet vào `InstancedBufferAttribute`: `aColor` (language), `aSeed`, `aFlags` (archived = dead planet). Radius nằm trong scale của instance matrix (`R = Rmin + k·log10(1+stars)`).
  3. MVP: cập nhật `instanceMatrix` trên CPU trong một `useFrame` duy nhất, ghi thẳng vào `Float32Array` cấp phát trước; đặt `needsUpdate = true`. Không dùng drei `<Instances>` cho planet (docs ghi rõ "comes at the cost of CPU overhead").
  4. Sau mỗi lần đổi matrix gọi `computeBoundingSphere()` (docs yêu cầu) hoặc đặt bounding sphere cố định bằng bán kính galaxy để frustum culling toàn cụm vẫn đúng.
  5. Giới hạn số moon hiển thị mỗi planet (ví dụ 8) — forks là power-law, một repo 50k forks không được sinh 50k instance.
  6. Label/tooltip: chỉ render HTML cho planet đang hover/focus, không gắn `<Html>` cho mọi planet.
- **Expected benefit:** **Estimated impact** — toàn scene < 10 draw call thay vì > 1,000.
- **Benefits:** ít draw call, một shader compile, bộ nhớ nhỏ. **Risks:** mọi planet phải dùng chung material → khác biệt hình ảnh phải đi qua attribute. **Trade-offs:** mất khả năng frustum-cull từng planet (không cần ở quy mô này).
- **Nâng cấp có điều kiện (không làm ở MVP):** chuyển orbit sang vertex shader (`uTime` + attribute `aOrbit`) nếu benchmark cho thấy bước cập nhật matrix > 1 ms ở 5,000 planets trên mobile.

### R2 — Ở lại WebGL2 / `WebGLRenderer` (S, 91)

- **Problem:** chọn graphics API.
- **Evidence:** số đo r183 (WebGPURenderer 2.2× CPU, first frame 5.2× chậm hơn ở scene nhiều mesh); benchmark instancing 0.186.1 (bằng nhau); Usta 2024 (lợi thế WebGPU chỉ ở pure API, không tối ưu); W3C vẫn là CR Draft; R3F mặc định tạo `THREE.WebGLRenderer`.
- **File:** `apps/web/components/GalaxyCanvas.tsx` — dùng `<Canvas>` mặc định, không truyền `gl` factory.
- **Steps:** không làm gì thêm. Pin version three.js (≥ r179 để có `reversedDepthBuffer`). Ghi một ADR ngắn: xem xét lại khi (a) cần compute shader, hoặc (b) `WebGPURenderer` ngang `WebGLRenderer` về CPU cost trên benchmark của chính repo.
- **Expected benefit:** tránh chi phí migration; **Estimated impact** về hiệu năng = 0 (đây là quyết định "không đổi").
- **Risks:** GLSL viết hôm nay có thể phải port sang TSL về sau (Chưa xác minh được mức độ). **Giảm thiểu:** giữ shader nhỏ, tập trung trong `packages/galaxy-engine/shaders`.

### R3 — On-demand rendering + frame-time governor điều khiển DPR (A, 88 / 87)

- **Problem:** mobile bị fill-rate-bound; render liên tục khi scene đứng yên làm nóng máy, tốn pin.
- **Evidence:** R3F "Scaling performance"; drei `PerformanceMonitor`/`AdaptiveDpr`; MDN (render vào back buffer nhỏ hơn).
- **File:**
  - `apps/web/components/GalaxyCanvas.tsx` — `frameloop`, `dpr`, `<PerformanceMonitor>`.
  - `apps/web/stores/qualityStore.ts` (Zustand) — `dpr`, `tier`, `reducedMotion`.
- **Steps:**
  1. `dpr` khởi đầu 1.5 (như ví dụ drei), biên `[1, 2]`; mobile (pointer: coarse) biên `[0.75, 1.5]`.
  2. `<PerformanceMonitor onIncline onDecline>` chỉnh `dpr` từng nấc; `onFallback` → khoá mức thấp nhất và tắt hiệu ứng phụ; nếu vẫn dưới ngưỡng thì chuyển 2D fallback.
  3. `frameloop="demand"` khi: orbit animation tắt, `prefers-reduced-motion`, tab ẩn, hoặc đang ở 2D fallback. Camera controls gọi `invalidate()` khi thay đổi. Khi orbit đang chạy thì `frameloop="always"` (demand không có tác dụng với animation liên tục — nói rõ để không kỳ vọng sai).
  4. Antialias: giữ MSAA mặc định của R3F trên desktop; tắt khi `dpr ≥ 2`.
- **Expected benefit:** **Estimated impact** — chi phí fragment tỉ lệ với dpr²; từ 2 xuống 1 giảm ~4× số pixel shade.
- **Risks:** dpr dao động gây nhấp nháy độ nét → dùng `flipflops` + `onFallback` để chốt. **Trade-offs:** hình mờ hơn trên máy yếu.

### R4 — Picking bằng analytic ray–sphere (A, 87)

- **Problem:** raycast mặc định duyệt triangle của từng instance.
- **Evidence:** three.js manual "Picking" (chi phí theo triangle; GPU picking phải vẽ 2 lần).
- **File:** `packages/galaxy-engine/renderers/PlanetInstances.tsx` (override `raycast`), helper thuần trong `packages/galaxy-engine/algorithms/raySphere.ts`.
- **Steps:**
  1. Override `mesh.raycast` của `InstancedMesh`: lặp qua mảng center/radius (đã có sẵn từ bước cập nhật matrix), test ray–sphere, push intersection kèm `instanceId` → hệ event của R3F (`onPointerMove`, `onClick`) hoạt động nguyên trạng.
  2. Nới radius pick tối thiểu theo pixel (planet nhỏ vẫn bấm được trên mobile).
  3. Hover: chỉ ghi `hoveredId` vào Zustand khi id đổi; highlight qua một uniform/attribute, không re-render React tree.
  4. Unit test (Vitest) cho `raySphere.ts`: trúng, trượt, ray xuất phát bên trong sphere, chọn sphere gần nhất.
- **Expected benefit:** **Estimated impact** — < 0.1 ms/lần pick ở 5,000 planets.
- **Risks:** pick theo sphere chứ không theo pixel (ring/atmosphere không tính). **Ngưỡng nâng cấp:** > ~50k object hoặc pick trên `Points` → GPU color picking 1×1 (tier B, để Phase 3).

### R5 — Depth: giới hạn scale + near/far động, bật reversed-Z (A, 86 / 83)

- **Problem:** z-fighting và jitter khi zoom galaxy → planet.
- **Evidence:** Reed (số % lỗi depth theo cấu hình); Upchurch & Desbrun 2012; three.js docs; web3dsurvey.
- **File:** `apps/web/components/GalaxyCanvas.tsx` (flag renderer), `apps/web/components/CameraRig.tsx` (near/far), hằng số scale trong `packages/galaxy-schema`.
- **Steps:**
  1. Quy ước unit: planet radius ∈ [0.5, 5], galaxy radius ≤ 5,000. Ghi thành hằng số dùng chung.
  2. Mỗi khi camera distance `d` tới target đổi: `near = max(0.01, d × 0.01)`, `far = d + 2 × galaxyRadius`, rồi `updateProjectionMatrix()`.
  3. `gl={{ reversedDepthBuffer: true }}`; thiết bị thiếu `EXT_clip_control` tự dùng depth thường (theo docs), khi đó bước 2 vẫn bảo vệ.
  4. **Không** bật `logarithmicDepthBuffer` (docs: mất early fragment test; và bị bỏ qua khi reversed depth đang bật).
- **Expected benefit:** **Estimated impact** — far/near giữ ≤ ~10^4 ở mọi mức zoom.
- **Risks:** reversed depth trên WebGL mới ổn định gần đây (forum có báo lỗi quanh r182) → kiểm thử trên Safari iOS và Android; nếu lỗi thì tắt flag, chỉ giữ bước 1–2. **Floating origin** để dành cho cluster view (Phase 2, tier B).

### R6 — Procedural shader, zero-allocation loop, 2 mức LOD (A, 82–85)

- **File:** `packages/galaxy-engine/shaders/*`, `packages/galaxy-engine/renderers/HeroPlanet.tsx`, `packages/galaxy-engine/renderers/Starfield.tsx`.
- **Steps:**
  1. Planet surface hoàn toàn procedural (màu language + noise theo `aSeed`); MVP không tải texture nào → không cần KTX2.
  2. Discrete LOD 2 mức: instanced icosphere cho mọi planet; khi focus 1 planet thì mount một `HeroPlanet` (mesh riêng, geometry và shader chi tiết hơn) và ẩn instance tương ứng. Dùng hysteresis khi chuyển (như tham số `hysteresis` của `THREE.LOD`) để không nhấp nháy.
  3. Starfield = `THREE.Points` tĩnh, sinh một lần từ seed.
  4. Không `new Vector3/Matrix4` trong `useFrame`; không `setState` trong frame loop (R3F pitfalls).
- **Expected benefit:** **Estimated impact** — 0 request texture, 0 MB texture VRAM, không có GC pause do frame loop.
- **Trade-offs:** noise nhiều octave đắt trên mobile → số octave là một tham số quality do R3 điều khiển.

### Không khuyến nghị cho MVP (tier B/C)

`WebGPURenderer`, `BatchedMesh` cho planet, billboard clouds, GPU-driven pipeline, occlusion culling, `three-mesh-bvh`, GPU color picking, spatial hashing, `logarithmicDepthBuffer`, `detect-gpu`, KTX2, OffscreenCanvas worker. Web Worker cho generation chỉ thêm khi đo được generation > 50 ms trên mobile.

---

## 5. Benchmark plan

**Harness:** một route nội bộ `apps/web/app/bench/page.tsx` nhận query `?n=100|1000|5000&variant=…&seed=…`, sinh galaxy tổng hợp từ seed cố định (không gọi GitHub), chạy camera path cố định 30 s sau 5 s warm-up, rồi xuất JSON. Chạy tự động bằng Playwright (Chromium) cho desktop; mobile đo trên thiết bị thật qua remote debugging (CPU throttling của DevTools không mô phỏng GPU nên chỉ dùng làm tham khảo).

**Metrics:**

| Metric | Cách đo |
|---|---|
| FPS, frame time p50/p95/p99 | delta `performance.now()` giữa các `requestAnimationFrame`, bỏ warm-up |
| Draw calls, triangles | `renderer.info.render.calls` / `.triangles` |
| GPU memory (ước lượng) | `renderer.info.memory.geometries/textures` + tính byte buffer thủ công (WebGL không có API query VRAM — MDN) |
| JS heap | `performance.memory.usedJSHeapSize` (Chromium), lấy đầu/cuối để phát hiện leak |
| Time-to-first-frame | `performance.mark` từ lúc mount `<Canvas>` đến frame đầu tiên có planet |
| CPU ms mỗi frame | `performance.now()` quanh `useFrame` update và quanh `gl.render` |
| Pick latency | thời gian trong `raycast` override, 1,000 lần pick ngẫu nhiên |

**Ma trận:** n ∈ {100, 1,000, 5,000} × thiết bị {desktop dGPU, laptop iGPU, Android tầm trung, iPhone} × 5 lần lặp, báo cáo median, xen kẽ thứ tự variant.

| Thí nghiệm | Baseline | Variant A | Variant B | Variant C |
|---|---|---|---|---|
| P1 draw calls | 1 `<mesh>` / planet | `InstancedMesh`, matrix cập nhật trên CPU | `InstancedMesh`, orbit trong vertex shader | drei `<Instances>` |
| P1 LOD | icosphere detail 3 cho tất cả | detail 1 | 2 tầng (gần = mesh, xa = `Points`) | — |
| P2 API | `WebGLRenderer` | `WebGPURenderer` (WebGPU backend) | `WebGPURenderer` + `forceWebGL` | — |
| P3 depth | near/far cố định (0.1 / 1e6) | near/far động | động + `reversedDepthBuffer` | `logarithmicDepthBuffer` |
| P4 picking | `InstancedMesh.raycast` mặc định | ray–sphere override | GPU picking 1×1 | `three-mesh-bvh` |
| P5 quality | dpr = devicePixelRatio, `always` | dpr cố định 1 | `PerformanceMonitor` adaptive | adaptive + `demand` khi idle |

P3 đo thêm chỉ số chất lượng: số pixel khác nhau giữa 2 frame liên tiếp khi camera đứng yên (z-fighting = nhấp nháy) tại 3 mức zoom.

**Pass criteria (đề xuất, điều chỉnh sau lần đo đầu):** desktop n = 1,000: p95 frame time ≤ 16.7 ms; mobile tầm trung n = 1,000: p95 ≤ 33 ms sau khi adaptive ổn định; draw calls ≤ 20; time-to-first-frame ≤ 1 s với dữ liệu cached; heap không tăng đơn điệu trong 30 s. Variant chỉ được nhận nếu thắng baseline ≥ 10% p95 trên ít nhất 2 loại thiết bị, nếu không thì giữ phương án đơn giản hơn.

Variant P2-A/B và P4-C/D chỉ để kiểm chứng quyết định "không dùng"; không cần chạy trước MVP.

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. "Benchmark" = có số đo trong nguồn mà phiên research này đọc được hay không.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Hierarchical geometric models for visible surface algorithms | James H. Clark | 1976 | CACM | N/A (journal) | 839 | 10.1145/360349.360354 (Crossref; S2 trả DOI bản in lại 1998) | Chưa xác minh được | N/A | Chưa xác minh được | Nền tảng của LOD và hierarchical culling |
| 2 | A Developer's Survey of Polygonal Simplification Algorithms | David P. Luebke | 2001 | IEEE CG&A | N/A (journal) | 425 | 10.1109/38.920624 | https://doi.org/10.1109/38.920624 | N/A | Chưa xác minh được | Survey và khung phân loại LOD |
| 3 | Visual navigation of large environments using textured clusters | Paulo W. C. Maciel, P. Shirley | 1995 | I3D | B | 390 | 10.1145/199404.199420 | https://doi.org/10.1145/199404.199420 | N/A | Chưa xác minh được | Impostor và chọn LOD theo cost/benefit |
| 4 | Billboard clouds for extreme model simplification | Xavier Décoret, F. Durand, F. Sillion, J. Dorsey | 2003 | ACM TOG | N/A (journal) | 238 | 10.1145/1201775.882326 | https://doi.org/10.1145/1201775.882326 | N/A | Chưa xác minh được | Thay mesh bằng tập billboard |
| 5 | Inside Geometry Instancing (GPU Gems 2, ch. 3) | Francesco Carucci | 2005 | GPU Gems 2 | N/A (book) | Chưa xác minh được | N/A | https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-3-inside-geometry-instancing | N/A | Có (batch/giây) | Lý do và kỹ thuật instancing |
| 6 | GPU-Driven Rendering Pipelines | Ulrich Haar, Sebastian Aaltonen | 2015 | SIGGRAPH 2015 course (Advances in Real-Time Rendering) | A* (course) | N/A | N/A | https://advances.realtimerendering.com/s2015/ | N/A | Chỉ định tính (abstract) | Cluster culling + indirect draw, không cần CPU |
| 7 | Optimized View Frustum Culling Algorithms for Bounding Boxes | Ulf Assarsson, T. Möller | 2000 | J. Graphics Tools | N/A (journal) | 204 | 10.1080/10867651.2000.10487517 | https://doi.org/10.1080/10867651.2000.10487517 | N/A | Chưa xác minh được | Frustum culling AABB/OBB tối ưu |
| 8 | Coherent Hierarchical Culling: Hardware Occlusion Queries Made Useful | J. Bittner, M. Wimmer, H. Piringer, W. Purgathofer | 2004 | Computer Graphics Forum | N/A (journal) | 224 | 10.1111/j.1467-8659.2004.00793.x | https://doi.org/10.1111/j.1467-8659.2004.00793.x | N/A | Chưa xác minh được | Occlusion query dùng temporal coherence |
| 9 | CHC++: Coherent Hierarchical Culling Revisited | O. Mattausch, J. Bittner, M. Wimmer | 2008 | Computer Graphics Forum | N/A (journal) | 98 | 10.1111/j.1467-8659.2008.01119.x | https://doi.org/10.1111/j.1467-8659.2008.01119.x | N/A | Chưa xác minh được | Cải tiến CHC |
| 10 | WebGPU: A New Graphic API for 3D WebGIS Applications | Z. Usta | 2024 | ISPRS Archives XLVIII-4/W9-2024 (GeoAdvances 2024), pp. 377–382 | Chưa xác minh được | 7 | 10.5194/isprs-archives-XLVIII-4-W9-2024-377-2024 | https://isprs-archives.copernicus.org/articles/XLVIII-4-W9-2024/377/2024/ | N/A | Có (runtime ms, 1–3,000 object) | WebGPU nhanh 2.5×–3× ở pure API; renderer three.js WebGPU chưa tối ưu |
| 11 | WebGL vs. WebGPU: A Performance Analysis for Web 3.0 | S. Chickerur, S. Balannavar, P. Hongekar, A. Prerna, S. Jituri | 2024 | Procedia Computer Science | N/A (journal) | 25 | 10.1016/j.procs.2024.03.281 | https://doi.org/10.1016/j.procs.2024.03.281 | Chưa xác minh được | Chưa xác minh được (403) | So sánh hiệu năng hai API |
| 12 | Optimal depth buffer for low-cost graphics hardware | Eugene Lapidous, Guo-Fang Jiao | 1999 | Workshop on Graphics Hardware | Chưa xác minh được | 27 | 10.1145/311534.311579 | https://doi.org/10.1145/311534.311579 | N/A | Chưa xác minh được | Phân tích complementary (reversed) depth |
| 13 | Tightening the Precision of Perspective Rendering | Paul Upchurch, M. Desbrun | 2012 | J. Graphics Tools | N/A (journal) | 8 | 10.1080/2151237X.2012.649987 | https://doi.org/10.1080/2151237X.2012.649987 | N/A | Chưa xác minh được | Infinite far plane; tách projection matrix |
| 14 | Depth Precision Visualized | "Nathan" (NVIDIA DevTech; họ không hiển thị trên trang) | Chưa xác minh được | NVIDIA Developer | N/A | N/A | N/A | https://developer.nvidia.com/content/depth-precision-visualized | N/A | Có (% lỗi depth) | Reversed-Z + float depth cho sai số 0% trong test |
| 15 | Using a floating origin to improve fidelity and performance of large, distributed virtual worlds | S2 ghi "C. Thomé" — Chưa xác minh được | 2005 | Int. Conf. on Cyberworlds | C | 16 | 10.1109/CW.2005.94 | https://doi.org/10.1109/CW.2005.94 | N/A | Chưa xác minh được | Floating origin |
| 16 | 3D Engine Design for Virtual Globes | Patrick Cozzi, K. Ring | 2011 | CRC Press (sách) | N/A (book) | 96 | 10.1201/9781439865583 | https://doi.org/10.1201/9781439865583 | Chưa xác minh được | Chưa xác minh được | Camera-relative rendering, depth precision ở scale lớn |
| 17 | A Survey on Bounding Volume Hierarchies for Ray Tracing | D. Meister, S. Ogaki, C. Benthin, M. Doyle, M. Guthe, J. Bittner | 2021 | Computer Graphics Forum | N/A (journal) | 144 | 10.1111/cgf.142662 | https://doi.org/10.1111/cgf.142662 | N/A | Chưa xác minh được | Survey BVH |
| 18 | On fast Construction of SAH-based Bounding Volume Hierarchies | I. Wald | 2007 | IEEE Symp. on Interactive Ray Tracing | Chưa xác minh được | 277 | 10.1109/RT.2007.4342588 | https://doi.org/10.1109/RT.2007.4342588 | N/A | Chưa xác minh được | Binned SAH build |
| 19 | Maximizing parallelism in the construction of BVHs, octrees, and k-d trees | Tero Karras | 2012 | HPG | Không có trong CORE2023 | 308 | 10.2312/EGGH/HPG12/033-037 | https://doi.org/10.2312/EGGH/HPG12/033-037 | N/A | Chưa xác minh được | LBVH song song |
| 20 | Heuristics for ray tracing using space subdivision | John MacDonald, K. Booth (theo S2) | 1990 | The Visual Computer | N/A (journal) | 398 | 10.1007/BF01911006 | https://doi.org/10.1007/BF01911006 | N/A | Chưa xác minh được | Surface Area Heuristic |
| 21 | Improved Computational Methods for Ray Tracing | H. Weghorst, G. Hooper, D. Greenberg | 1984 | ACM TOG | N/A (journal) | 419 | 10.1145/357332.357335 | https://doi.org/10.1145/357332.357335 | N/A | Chưa xác minh được | Item buffer (tiền thân GPU ID picking) |
| 22 | Optimized Spatial Hashing for Collision Detection of Deformable Objects | M. Teschner, B. Heidelberger, M. Müller, D. Pomerantes, M. Gross | 2003 | VMV | Không có trong CORE2023 | 659 | Chưa xác minh được | Chưa xác minh được | N/A | Chưa xác minh được | Spatial hash grid |
| 23 | GST: GPU-decodable supercompressed textures | P. Krajcevski, S. Pratapa, D. Manocha | 2016 | ACM TOG | N/A (journal) | 8 | 10.1145/2980179.2982439 | https://doi.org/10.1145/2980179.2982439 | Chưa xác minh được | Chưa xác minh được | Supercompressed texture decode trên GPU |

**Official docs & nguồn kỹ thuật (không peer-review):**

- three.js docs: `WebGLRenderer`, `WebGPURenderer`, `InstancedMesh`, `BatchedMesh`, `LOD`, `Points`, `KTX2Loader` — https://threejs.org/docs/
- three.js manual, "Picking" — https://threejs.org/manual/pages/picking.html
- three.js Migration Guide — https://github.com/mrdoob/three.js/wiki/Migration-Guide
- R3F: https://r3f.docs.pmnd.rs/advanced/scaling-performance · https://r3f.docs.pmnd.rs/advanced/pitfalls · https://r3f.docs.pmnd.rs/api/canvas
- drei: https://drei.docs.pmnd.rs/performances/performance-monitor · https://drei.docs.pmnd.rs/performances/adaptive-dpr · https://drei.docs.pmnd.rs/performances/instances
- MDN: https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices · https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- web.dev: https://web.dev/blog/webgpu-supported-major-browsers (2025-11-25) · https://web.dev/articles/offscreen-canvas
- Chrome for Developers, "From WebGL to WebGPU" (F. Beaufort, 2023-09-19) — https://developer.chrome.com/blog/from-webgl-to-webgpu (không có số benchmark)
- W3C WebGPU, Candidate Recommendation Draft, 2026-11-16 — https://www.w3.org/TR/webgpu/
- Khronos KTX — https://www.khronos.org/ktx/ (repo: https://github.com/KhronosGroup/KTX-Software)
- web3dsurvey, `EXT_clip_control` — https://web3dsurvey.com/webgl2/extensions/EXT_clip_control
- `gkjohnson/three-mesh-bvh` — https://github.com/gkjohnson/three-mesh-bvh
- `pmndrs/detect-gpu` — https://github.com/pmndrs/detect-gpu
- CORE portal — https://portal.core.edu.au/conf-ranks/

**Số đo cộng đồng (dùng làm bằng chứng thực nghiệm three.js, không peer-review):**

- "WebGPURenderer 2x slower CPU and 5-10x slower first frame than WebGLRenderer on many-mesh scenes (r183)", 2026-05-29 — https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904
- "Three.js plant instancing benchmark: 240 desktop samples", 2026-10-22 — https://discourse.threejs.org/t/three-js-plant-instancing-benchmark-240-desktop-samples-csv-json-and-a-standalone-harness/95719

---

## 7. Giới hạn của research này

- Không có số đo peer-review nào cho three.js instancing trên **mobile**; mọi kỳ vọng mobile là Estimated impact cho đến khi chạy benchmark ở mục 5.
- Hai nguồn số đo three.js mạnh nhất là bài forum, mỗi bài một máy desktop.
- Chưa đọc full text của phần lớn paper kinh điển (chỉ xác minh metadata qua S2), nên cột "Measured gain" của chúng để trống có chủ đích.
- Chưa tra API three.js qua tài liệu theo version cụ thể; trước khi code cần đối chiếu lại `reversedDepthBuffer`, chữ ký `raycast` và `InstancedBufferAttribute` với version three.js được pin.
