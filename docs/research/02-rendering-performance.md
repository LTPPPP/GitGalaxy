# 02 — Rendering performance & scalability (browser, real-time)

> Scope: `packages/galaxy-engine/renderers`, `packages/galaxy-engine/shaders`, the R3F scene in `apps/web/components`.
> Research date: 2026-12-22. The repo is empty (greenfield), so every "Expected benefit" not quoted from a source is explicitly marked **Estimated impact**.
> Convention: any field that could not be verified from the source page is marked verbatim **"Not verified"**. Citation counts come from the Semantic Scholar Graph API (S2) on 2026-12-22. CORE ranks come from portal.core.edu.au (CORE2023) on 2026-12-22; the CORE portal only ranks conferences, so journals are marked "N/A (journal)".

---

## 1. Problems

| # | Problem | Related KPI | Actual bottleneck |
|---|---|---|---|
| P1 | 1,000+ planets + moons + orbits + starfield at 60 FPS | 60 FPS desktop, 1000+ planets/scene | The number of draw calls (CPU-bound) and the fragment shader's fill-rate (GPU-bound on mobile), not the triangle count |
| P2 | WebGL2 or WebGPU | $0 hosting, mobile support, 30-day MVP | Maturity of three.js `WebGPURenderer`, browser coverage, shaders written in GLSL per the spec |
| P3 | Depth precision when zooming from the galaxy down to 1 planet | Smooth zoom, no z-fighting | The far/near ratio and float32 at large coordinates |
| P4 | Picking (hover/click) among thousands of objects | Smooth interaction | The default raycast walks the triangles of every instance on the main thread |
| P5 | Adaptive quality on weak GPUs/mobile | Mobile support + 2D fallback | Fill-rate by DPR, continuous rendering while the scene is still, GC, main-thread jank |

Overarching observation (measurements in section 3): with instancing, 1,000 planets is a **small** workload. A community benchmark from 10/2026 measured 10,000 instances × 6,056 triangles still hitting the 60 FPS cap on a strong desktop GPU. Therefore most of the "heavy-duty" techniques (GPU-driven pipeline, occlusion culling, BVH, WebGPU, OffscreenCanvas) are **not recommended for the MVP**.

---

## 2. Candidate methods

Scoring scale: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance improvement 15 · Compatibility 15 · Implementation complexity 10 (simple = high) · Maintenance cost 5 (low = high). Tier: S 90–100, A 80–89, B 70–79, C < 70. Only S/A are recommended.

The "Measured gain" column only lists figures present in the source; where there are none it says "No figures in the source".

### P1 — Draw-call reduction, LOD, culling

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **GPU instancing (`THREE.InstancedMesh`)** | Carucci, "Inside Geometry Instancing"; three.js docs `InstancedMesh`; R3F "Scaling performance" | GPU Gems 2 ch.3 (book); official docs | 2005 | N/A (book chapter) | Not verified | GPU Gems 2: the CPU can only submit ~1,000–4,000 batches/frame at 30 FPS (citing Wloka 2003). R3F docs: draw calls "no more than 1000 as the very maximum, and optimally a few hundred or less". three.js 0.186.1 benchmark (10/2026): 10k instances × 6,056 tris = 59.99 FPS (hits vsync), 100k = ~20.2 FPS | Low | Yes (core three.js) | **93** | **S** |
| **Point sprites (`THREE.Points`) for the starfield / very distant planets** | three.js docs `Points`; MDN WebGL best practices (batching); the impostor concept of Maciel & Shirley | Official docs; I3D | 1995 (paper) | I3D: B | 390 | MDN: "If you have 1000 sprites to paint, try to do it as a single drawArrays()" — no FPS figures | Low | Yes | **85** | **A** |
| **Discrete LOD, 2 levels: instanced low-poly + 1 high-detail "hero planet" on focus** | Clark 1976; Luebke 2001 (survey); three.js `LOD`; drei `<Detailed />` | CACM; IEEE CG&A | 1976 / 2001 | N/A (journal) | 839 / 425 | No figures in the source applicable to WebGL | Low | Yes | **82** | **A** |
| **Shader LOD (fewer noise octaves by on-screen size)** | Luebke 2001 (LOD framework); no WebGL-specific paper | IEEE CG&A | 2001 | N/A (journal) | 425 | No figures in the source | Medium | Yes (hand-written GLSL) | **76** | B |
| Impostor / textured clusters | Maciel & Shirley, "Visual navigation of large environments using textured clusters" | I3D 1995 | 1995 | B | 390 | Not verified (full text could not be read) | Medium–high | Partial | 72 | B |
| Billboard clouds | Décoret, Durand, Sillion, Dorsey | ACM TOG (S2 lists the venue as TOG) | 2003 | N/A (journal); SIGGRAPH: A* | 238 | Not verified | High (needs offline simplification) | No (on three.js) | 58 | C |
| `THREE.BatchedMesh` (multi-draw) | three.js docs `BatchedMesh` | Official docs | r159+ | N/A | N/A | 10/2026 benchmark: render call counter at 1k objects = 1 (WebGL) but **1,001** on the WebGPU backend | Medium | Yes, but meant for *differing geometries* | 72 | B |
| Merged static geometry (for orbit lines) | MDN WebGL best practices (batching) | Official docs | — | N/A | N/A | No figures in the source | Low | Yes | **81** | **A** (static orbits only) |
| GPU-driven rendering pipeline | Haar & Aaltonen, "GPU-Driven Rendering Pipelines" | SIGGRAPH 2015 course "Advances in Real-Time Rendering" (not peer-reviewed) | 2015 | SIGGRAPH: A* (course, not a technical paper) | N/A | Abstract: "hundreds of thousands of independent objects ... at 60 FPS" (console/PC, not web) | Very high (needs indirect draw + compute) | Not on WebGL2 | 55 | C |
| Hierarchical frustum culling | Assarsson & Möller, "Optimized View Frustum Culling Algorithms for Bounding Boxes" | J. Graphics Tools | 2000 | N/A (journal) | 204 | Not verified | three.js already has it per-object; per-instance must be hand-written | Yes (built-in) | 74 | B |
| Occlusion culling (CHC / CHC++) | Bittner et al. 2004; Mattausch et al. 2008 | Computer Graphics Forum | 2004 / 2008 | N/A (journal) | 224 / 98 | Not verified | High | No | 48 | C |

Reasons for the low rankings: a space scene is sparse, with almost no occluders → occlusion culling has nothing to cull. The GPU-driven pipeline and billboard clouds solve the problem of 10^5–10^6 objects with diverse meshes, not 10^3 identical spheres.

### P2 — WebGL2 vs WebGPU

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **WebGL2 + `THREE.WebGLRenderer` (R3F's default)** | R3F Canvas docs; three.js docs; r183 forum measurements; 10/2026 benchmark | Official docs + community measurements (not peer-reviewed) | 2026 | N/A | N/A | r183, 4,000 individual meshes, RTX 4090 Laptop, Chrome 148: CPU render 4.5 ms (WebGL) vs 9.7 ms (WebGPU backend) vs 10.3 ms (`forceWebGL`); first frame 32 ms vs 167 ms vs 344 ms. With instancing: equal FPS (59.99 / 59.99 / 59.99 at 1k and 10k; 20.26 / 20.15 / 20.24 at 100k) | Low | Yes | **91** | **S** |
| three.js `WebGPURenderer` (auto fallback to WebGL2) | three.js docs `WebGPURenderer`; web.dev 2025-11-25 | Official docs | 2025–2026 | N/A | N/A | As above: ~2.2× slower on CPU in many-mesh scenes, on par in instanced scenes | Medium–high (async init; GLSL per the spec must be rewritten — see Verification log) | Partial | 64 | C |
| Raw WebGPU API | Usta 2024 (ISPRS Archives, peer-reviewed); Chickerur et al. 2024 (Procedia CS) | ISPRS Archives XLVIII-4/W9; Procedia Computer Science | 2024 | Not verified | 7 / 25 | Usta: "WebGPU performs 2.5x-3x better performance than WebGL" when **no optimisation technique and no library is used** (1–3,000 objects, pure API). Same paper: THREE.js WebGPU r154 = 3.2 ms but r156 = 6.7 ms for the same data → "not sufficiently optimized" | Very high (drops three.js/R3F) | Does not fit the stack | 45 | C |

P2 conclusion: **WebGPU is not recommended for the MVP.** The evidence in favour of WebGPU (Usta 2024) measures the *no instancing, no library* case; exactly the case GitGalaxy will avoid. Once instancing is used, the measurements show the backend makes no difference, while `WebGPURenderer` costs more CPU and has a slower first frame — running against the "<1s cached galaxy load" KPI.

Browser support (web.dev, 2025-11-25): Chrome/Edge 113+ on Windows (D3D12), macOS, ChromeOS; Chrome 121+ on Android 12+ with Qualcomm/ARM GPUs; Firefox 141 on Windows, Firefox 145 on macOS Tahoe 26 ARM64; Safari 26 (macOS/iOS/iPadOS/visionOS 26). Linux (Chromium), and Linux/Android/Intel Mac (Firefox) are listed as "in progress". The status of the "in progress" items as of exactly 12/2026: **Not verified**. W3C WebGPU spec: Candidate Recommendation Draft, 16 November 2026 (not yet a Recommendation).

### P3 — Depth precision & scale range

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Scale bounded by design + dynamic near/far based on camera distance** | Reed, "Depth Precision Visualized" (NVIDIA Developer); Upchurch & Desbrun 2012 | NVIDIA dev article; J. Graphics Tools | 2012 | N/A (journal) | 8 | Reed (near 0.1, far 10K, float32, standard projection): 45% of depths indistinguishable, 18% swapped in order — showing the near plane is the decisive variable | Low | Yes | **86** | **A** |
| **Reversed-Z (`reversedDepthBuffer: true`)** | Lapidous & Jiao 1999; Reed; three.js docs `WebGLRenderer` | Workshop on Graphics Hardware; NVIDIA; official docs | 1999 | Not verified | 27 | Reed: reversed-Z + float32 = 0% indistinguishable, 0% swapped; reversed-Z + int24 = 76% indistinguishable. three.js docs: "more faster and accurate version than logarithmic depth buffer". Requires `EXT_clip_control`: 94.95% of WebGL2 devices (Android 70.66%, Samsung Internet 1.28%) per web3dsurvey | Low (1 flag) | Yes since r179 (the parameter name changed in r179); falls back to regular depth | **83** | **A** |
| Logarithmic depth buffer (`logarithmicDepthBuffer: true`) | three.js docs; Cozzi & Ring, *3D Engine Design for Virtual Globes* | Official docs; book (CRC Press) | 2011 | N/A (book) | 96 | No figures. three.js docs warn: using `gl_FragDepth` → "disables the Early Fragment Test optimization and can cause a decrease in performance" | Low (1 flag) | Yes | 72 | B |
| Floating origin / camera-relative rendering | Thorne, "Using a floating origin to improve fidelity and performance of large, distributed virtual worlds"; Cozzi & Ring 2011 | Int. Conf. on Cyberworlds | 2005 | C | 16 | Not verified (full text could not be read) | Medium | Yes (common pattern) | 75 | B |

Because GitGalaxy is a stylised scene (not true astronomical scale), the cheapest approach is to **not create the problem**: keep the whole galaxy within ~10^3–10^4 units, with planets ~1 unit. Floating origin is only needed once a cluster view (Organization = galaxy cluster) pushes coordinates beyond ~10^5.

### P4 — Picking

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Analytic ray–sphere over the instance array (override `raycast`), throttled per frame** | three.js manual "Picking" (states the per-triangle raycast cost); basic geometry | Official docs | — | N/A | N/A | Manual: "If your scene has 1000 objects and each object has 1000 triangles then 1 million triangles will need to be checked" — ray–sphere drops the triangle step entirely. No ms figures in the source | Low (~20 lines) | Yes | **87** | **A** |
| BVH raycasting (`three-mesh-bvh`) | Meister et al. 2021 (survey); Wald 2007; Karras 2012; MacDonald & Booth 1990 (SAH); repo `gkjohnson/three-mesh-bvh` | CGF; IEEE Symp. Interactive Ray Tracing; HPG; The Visual Computer | 2021 / 2007 / 2012 / 1990 | N/A (journal) / Not verified / not in CORE2023 / N/A (journal) | 144 / 277 / 308 / 398 | README: "Casting 500 rays against an 80,000 polygon model at 60fps!" (for a large triangle mesh, not many spheres) | Medium (extra dependency) | Yes (MIT, 3.7k stars) | 78 | B |
| GPU color picking (item buffer, render 1×1 pixel) | three.js manual "Picking"; Weghorst, Hooper & Greenberg 1984 (item buffer) | Official docs; ACM TOG | 1984 | N/A (journal) | 419 | Manual: "Every object has to be drawn twice"; speed "it really depends" — no figures | Medium–high (2nd scene, render target, ID shader) | Yes | 74 | B |
| Spatial hashing (uniform grid) | Teschner et al., "Optimized Spatial Hashing for Collision Detection of Deformable Objects" | VMV 2003 | 2003 | not in CORE2023 | 659 | Not verified | Medium | Hand-written | 64 | C |

At n = 1,000–5,000 spheres, brute-force O(n) ray–sphere every frame is a few thousand multiplications — **Estimated impact:** under 0.1 ms. Acceleration structures (BVH, hash) are only worthwhile at n ≥ ~10^5 or when picking on triangle meshes.

### P5 — Adaptive quality, mobile, main thread

| Method | Paper/Source | Venue | Year | CORE | Citations (S2) | Measured gain | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **On-demand rendering (`frameloop="demand"` + `invalidate()`)** | R3F "Scaling performance" | Official docs | — | N/A | N/A | No figures; docs: "render frames whenever it detects prop changes" | Low | Yes | **88** | **A** |
| **Frame-time governor + dynamic resolution (`<PerformanceMonitor>` → `dpr`)** | drei `PerformanceMonitor`, `AdaptiveDpr`; MDN WebGL best practices | Official docs | — | N/A | N/A | MDN: "A common (and easy) way to trade off quality for speed is rendering into a smaller back buffer, and upscaling the result" — no figures | Low | Yes | **87** | **A** |
| **Procedural shaders instead of textures** | MDN WebGL best practices (VRAM/mipmap cost) | Official docs | — | N/A | N/A | No figures. MDN: mipmaps "+33% memory"; procedural = 0 bytes of texture | Medium (writing GLSL) | Yes | **82** | **A** |
| **Zero-allocation frame loop (pre-allocated typed arrays, mutated via refs)** | R3F "Pitfalls" | Official docs | — | N/A | N/A | No figures; docs: "Try to avoid creating too much effort for the garbage collector, re-pool objects when you can!" | Low | Yes | **85** | **A** |
| Device capability detection (`detect-gpu`) | repo `pmndrs/detect-gpu` | Open-source lib | — | N/A | N/A | Tiers based on gfxbench FPS benchmarks; the README says the data source "stopped updating in December 2025" | Low (extra dependency) | Yes (MIT, 1.2k stars) but the data is frozen | 71 | B |
| KTX2 / Basis Universal textures | Khronos KTX; three.js `KTX2Loader`; Krajcevski, Pratapa & Manocha, "GST: GPU-decodable supercompressed textures" | Khronos; ACM TOG | 2016 | N/A (journal) | 8 | Khronos: ETC1S "significantly smaller transmission and GPU memory sizes than JPEG and PNG" — no figures on the page | Medium (asset pipeline + WASM transcoder) | Yes | 72 | B |
| Web Worker for galaxy generation/layout | MDN OffscreenCanvas/Workers; R3F docs (`startTransition`) | Official docs | — | N/A | N/A | R3F docs: creating 510 `TextGeometry` at once causes "approximately 1.5 seconds of pure jank" on an Apple M1 (an example of main-thread jank, not a worker measurement) | Medium | Yes | 76 | B |
| OffscreenCanvas rendering in a worker | web.dev "OffscreenCanvas"; MDN | Official docs | — | N/A | N/A | No figures; MDN: Baseline widely available since 03/2023 | High (no DOM, input events must be proxied, three.js needs `style.width/height`) | Partial | 60 | C |

`detect-gpu` is ruled out because its benchmark data stopped updating: devices released after 12/2025 will not be classified correctly. Measuring at runtime with `PerformanceMonitor` on the user's own device is both more accurate and adds no dependency.

---

## 3. Verification log

All accessed on 2026-12-22.

| Source | Verified (from the source page) | Not verified |
|---|---|---|
| Clark 1976 | Title, author (James H. Clark), year, venue CACM, 839 citations — S2 | S2 returns DOI `10.1145/280811.280921`; DOI `10.1145/360349.360354` is not in S2. The original DOI 10.1145/360349.360354 was verified via Crossref (see 07-verification.md) |
| Luebke 2001 (survey) | Title, author, IEEE CG&A, DOI `10.1109/38.920624`, 425 citations — S2 | Full text not read |
| Luebke et al., *Level of Detail for 3D Graphics* (book, 2002) | — | S2 returns a record with the wrong authors → all metadata and citations: Not verified. Not used as scoring evidence |
| Maciel & Shirley 1995 | Title, authors, I3D, DOI `10.1145/199404.199420`, 390 citations — S2; CORE I3D = B | Benchmark figures in the paper |
| Schaufler 1995, "Dynamically Generated Impostors" | — | Not found on S2 → removed from the table |
| Décoret et al. 2003 | Title, authors, year, DOI `10.1145/1201775.882326`, 238 citations — S2 (venue listed as ACM TOG) | Whether it belongs to the SIGGRAPH 2003 proceedings; benchmark figures |
| Carucci, GPU Gems 2 ch.3 | Title, author, Lionhead Studios, 2005, the batches/second figures — NVIDIA page | Citation count |
| Haar & Aaltonen, SIGGRAPH 2015 | Title, speakers (Ubisoft), abstract, slide link — advances.realtimerendering.com/s2015 | The course page lists only 2 speakers; the name Wihlidal is often attached: Not verified. No DOI |
| Assarsson & Möller 2000 | Title, authors, DOI `10.1080/10867651.2000.10487517`, 204 citations — S2 | Benchmark figures |
| Bittner et al. 2004 (CHC) / Mattausch et al. 2008 (CHC++) | Title, authors, CGF, DOI `10.1111/j.1467-8659.2004.00793.x` / `10.1111/j.1467-8659.2008.01119.x`, 224 / 98 citations — S2 | Benchmark figures |
| Usta 2024 | Title, author, ISPRS Archives XLVIII-4/W9-2024 pp. 377–382, DOI, "peer-reviewed" (stated in the PDF footer), dataset Table 1, the 2.5×–3× conclusion, the r154/r156 figures — read directly from the PDF | Test hardware/browser (not seen in the pages read); S2 has 7 citations but the S2 record lacks DOI/venue |
| Chickerur et al. 2024 | Title, authors, Procedia Computer Science, DOI `10.1016/j.procs.2024.03.281`, 25 citations — S2 | ScienceDirect returned 403 → **every measurement in the paper: Not verified**; not used for scoring |
| OpenReview paper on WebGPU frameworks being slower than WebGL | — | The page blocks bots → title/authors/venue/figures: Not verified; not used |
| three.js forum, r183 (2026-05-29) | Version, hardware, table of CPU ms / first frame figures | Not peer-reviewed; the responder is not a maintainer; GitHub issue #30560 not read |
| three.js forum, instancing benchmark (2026-10-22) | Version 0.186.1, hardware (RTX 5070 Ti, Ryzen 9 9950X, Chromium 155), methodology, FPS table, BatchedMesh counter | Not peer-reviewed; desktop only; raw CSV not read; no frame-time figures |
| web.dev "WebGPU supported in major browsers" | The date 2025-11-25 and the version/OS list | Status of Linux / Firefox Android as of 12/2026 |
| W3C WebGPU | Candidate Recommendation Draft, 16 November 2026 | — |
| three.js docs (`WebGLRenderer`, `WebGPURenderer`, `InstancedMesh`, `BatchedMesh`, `LOD`, `Points`, `KTX2Loader`), Migration Guide | Every quote in this document; `reverseDepthBuffer` → `reversedDepthBuffer` at r178→179; `InstancedMesh.frustumCulled = true` by default since r151; latest release listed: r189 | The manual page `threejs.org/manual/en/webgpurenderer` returned 404 → the statement "`WebGPURenderer` does not run `ShaderMaterial`/GLSL, it must be rewritten in TSL" is general knowledge, **Not verified** in this session |
| Reed, "Depth Precision Visualized" | Title, the % figures, recommendations — NVIDIA page (the page only gives the name "Nathan") | The author's surname and the publication date are not shown on the page |
| Lapidous & Jiao 1999 | Title, authors, Workshop on Graphics Hardware, DOI `10.1145/311534.311579`, 27 citations — S2 | CORE rank; figures in the paper |
| Upchurch & Desbrun 2012 | Title, authors, J. Graphics Tools, DOI `10.1080/2151237X.2012.649987`, 8 citations — S2 | Full text |
| Thorne 2005 | Title, Int. Conf. on Cyberworlds, DOI `10.1109/CW.2005.94`, 16 citations — S2; CORE CW = C | S2 lists the author as "C. Thomé" (most likely an OCR error for "Thorne"): the exact author name is Not verified; benchmark figures |
| Cozzi & Ring 2011 | Title, authors, DOI `10.1201/9781439865583`, 96 citations — S2 | The content of the depth/precision chapter was not read directly |
| web3dsurvey `EXT_clip_control` (WebGL2) | 94.95% overall; by platform and browser | Date of the dataset |
| Meister et al. 2021 / Wald 2007 / Karras 2012 / MacDonald & Booth 1990 / Karras & Aila 2013 | Title, authors, venue, DOI, citations (144 / 277 / 308 / 398 / 168) — S2 | Benchmark figures; CORE for HPG and IEEE RT (the portal search returned no results) |
| Weghorst et al. 1984 | Title, authors, ACM TOG, DOI `10.1145/357332.357335`, 419 citations — S2 | — |
| Hanrahan & Haeberli 1990 | — | Not found on S2 → removed |
| Teschner et al. 2003 | Title, authors, VMV, 659 citations — S2 | DOI (S2 has none); CORE (not in CORE2023) |
| Krajcevski et al. 2016 (GST) | Authors, ACM TOG, 2016, 8 citations, DOI `10.1145/2980179.2982439` — S2 (S2 lists the title as "GST") | Benchmark figures |
| `gkjohnson/three-mesh-bvh` | MIT, 3.7k stars, the "500 rays…" quote — GitHub README | Latest version; `InstancedMesh` support is not mentioned in the README |
| `pmndrs/detect-gpu` | MIT, 1.2k stars, tier definitions, the note that gfxbench stopped updating in 12/2025 — README | — |
| R3F docs (scaling-performance, pitfalls, canvas), drei docs (PerformanceMonitor, AdaptiveDpr, Instances) | Every quote | — |
| MDN (WebGL best practices, OffscreenCanvas), web.dev OffscreenCanvas, Khronos KTX | Every quote | Intel "Dynamic Resolution Rendering" (URL 404) → not used |
| CORE portal | SIGGRAPH A*, I3D B, IEEE VIS A, EuroVis B, Graphics Interface B, Cyberworlds C | HPG, Web3D, VMV, IEEE RT: no results in CORE2023; Workshop on Graphics Hardware: not looked up |

---

## 4. Recommended methods & repo mapping

Tier S/A only. Order = implementation order.

### R1 — Instancing for everything that repeats (S, 93)

- **Problem:** every `<mesh>` is a draw call; 1,000 planets + moons already exceeds the budget R3F states ("a few hundred or less").
- **Evidence:** GPU Gems 2 ch.3; three.js `InstancedMesh` docs; R3F docs; 0.186.1 benchmark (10k instances still hit 60 FPS).
- **File:**
  - `packages/galaxy-engine/renderers/PlanetInstances.tsx` — 1 `InstancedMesh` for all planets.
  - `packages/galaxy-engine/renderers/MoonInstances.tsx` — 1 `InstancedMesh` for moons.
  - `packages/galaxy-engine/renderers/Starfield.tsx` — 1 `THREE.Points`.
  - `packages/galaxy-engine/renderers/OrbitLines.tsx` — 1 pre-merged `LineSegments`.
  - `packages/galaxy-engine/shaders/planet.vert.glsl`, `planet.frag.glsl`.
- **Steps:**
  1. Shared geometry: `IcosahedronGeometry(1, 3)`; shared material (1 `ShaderMaterial`).
  2. Per-planet data goes into `InstancedBufferAttribute`: `aColor` (language), `aSeed`, `aFlags` (archived = dead planet). The radius lives in the scale of the instance matrix (`R = Rmin + k·log10(1+stars)`).
  3. MVP: update `instanceMatrix` on the CPU in a single `useFrame`, writing straight into a pre-allocated `Float32Array`; set `needsUpdate = true`. Do not use drei `<Instances>` for planets (the docs state plainly "comes at the cost of CPU overhead").
  4. After every matrix change call `computeBoundingSphere()` (required by the docs) or set a fixed bounding sphere equal to the galaxy radius so that frustum culling of the whole cluster stays correct.
  5. Cap the number of moons shown per planet (e.g. 8) — forks follow a power law, a repo with 50k forks must not spawn 50k instances.
  6. Labels/tooltips: render HTML only for the planet being hovered/focused, do not attach `<Html>` to every planet.
- **Expected benefit:** **Estimated impact** — the whole scene at < 10 draw calls instead of > 1,000.
- **Benefits:** few draw calls, a single shader compile, small memory footprint. **Risks:** every planet must share one material → visual differences have to go through attributes. **Trade-offs:** loses the ability to frustum-cull individual planets (not needed at this scale).
- **Conditional upgrade (not done in the MVP):** move orbits into the vertex shader (`uTime` + an `aOrbit` attribute) if the benchmark shows the matrix update step > 1 ms at 5,000 planets on mobile.

### R2 — Stay on WebGL2 / `WebGLRenderer` (S, 91)

- **Problem:** choosing the graphics API.
- **Evidence:** r183 measurements (WebGPURenderer 2.2× CPU, first frame 5.2× slower in many-mesh scenes); 0.186.1 instancing benchmark (equal); Usta 2024 (WebGPU's advantage is only in pure API, unoptimised); W3C is still a CR Draft; R3F creates `THREE.WebGLRenderer` by default.
- **File:** `apps/web/components/GalaxyCanvas.tsx` — use the default `<Canvas>`, do not pass a `gl` factory.
- **Steps:** nothing extra to do. Pin the three.js version (≥ r179 to get `reversedDepthBuffer`). Write a short ADR: revisit when (a) compute shaders are needed, or (b) `WebGPURenderer` matches `WebGLRenderer` in CPU cost on this repo's own benchmark.
- **Expected benefit:** avoids migration cost; **Estimated impact** on performance = 0 (this is a "no change" decision).
- **Risks:** GLSL written today may have to be ported to TSL later (extent Not verified). **Mitigation:** keep shaders small and concentrated in `packages/galaxy-engine/shaders`.

### R3 — On-demand rendering + frame-time governor driving DPR (A, 88 / 87)

- **Problem:** mobile is fill-rate-bound; rendering continuously while the scene is still heats up the device and drains the battery.
- **Evidence:** R3F "Scaling performance"; drei `PerformanceMonitor`/`AdaptiveDpr`; MDN (rendering into a smaller back buffer).
- **File:**
  - `apps/web/components/GalaxyCanvas.tsx` — `frameloop`, `dpr`, `<PerformanceMonitor>`.
  - `apps/web/stores/qualityStore.ts` (Zustand) — `dpr`, `tier`, `reducedMotion`.
- **Steps:**
  1. `dpr` starts at 1.5 (as in the drei example), bounds `[1, 2]`; mobile (pointer: coarse) bounds `[0.75, 1.5]`.
  2. `<PerformanceMonitor onIncline onDecline>` adjusts `dpr` one step at a time; `onFallback` → lock to the lowest level and turn off secondary effects; if still below the threshold, switch to the 2D fallback.
  3. `frameloop="demand"` when: orbit animation is off, `prefers-reduced-motion`, the tab is hidden, or in the 2D fallback. Camera controls call `invalidate()` on change. While orbits are running use `frameloop="always"` (demand has no effect with continuous animation — stated explicitly to avoid wrong expectations).
  4. Antialiasing: keep R3F's default MSAA on desktop; turn it off when `dpr ≥ 2`.
- **Expected benefit:** **Estimated impact** — fragment cost scales with dpr²; going from 2 down to 1 cuts the number of shaded pixels by ~4×.
- **Risks:** an oscillating dpr causes sharpness flicker → use `flipflops` + `onFallback` to settle it. **Trade-offs:** a blurrier image on weak devices.

### R4 — Picking with analytic ray–sphere (A, 87)

- **Problem:** the default raycast walks the triangles of every instance.
- **Evidence:** three.js manual "Picking" (cost per triangle; GPU picking has to draw twice).
- **File:** `packages/galaxy-engine/renderers/PlanetInstances.tsx` (override `raycast`), pure helper in `packages/galaxy-engine/algorithms/raySphere.ts`.
- **Steps:**
  1. Override `mesh.raycast` of the `InstancedMesh`: loop over the center/radius array (already available from the matrix update step), test ray–sphere, push an intersection with `instanceId` → R3F's event system (`onPointerMove`, `onClick`) works as is.
  2. Widen the minimum pick radius in pixels (small planets remain tappable on mobile).
  3. Hover: write `hoveredId` to Zustand only when the id changes; highlight through a uniform/attribute, without re-rendering the React tree.
  4. Unit tests (Vitest) for `raySphere.ts`: hit, miss, ray originating inside the sphere, picking the nearest sphere.
- **Expected benefit:** **Estimated impact** — < 0.1 ms/pick at 5,000 planets.
- **Risks:** picking is per sphere, not per pixel (rings/atmosphere are not counted). **Upgrade threshold:** > ~50k objects or picking on `Points` → 1×1 GPU color picking (tier B, left for Phase 3).

### R5 — Depth: bounded scale + dynamic near/far, enable reversed-Z (A, 86 / 83)

- **Problem:** z-fighting and jitter when zooming galaxy → planet.
- **Evidence:** Reed (% of depth errors per configuration); Upchurch & Desbrun 2012; three.js docs; web3dsurvey.
- **File:** `apps/web/components/GalaxyCanvas.tsx` (renderer flag), `apps/web/components/CameraRig.tsx` (near/far), scale constants in `packages/galaxy-schema`.
- **Steps:**
  1. Unit convention: planet radius ∈ [0.5, 5], galaxy radius ≤ 5,000. Record these as shared constants.
  2. Whenever the camera distance `d` to the target changes: `near = max(0.01, d × 0.01)`, `far = d + 2 × galaxyRadius`, then `updateProjectionMatrix()`.
  3. `gl={{ reversedDepthBuffer: true }}`; devices lacking `EXT_clip_control` automatically use regular depth (per the docs), in which case step 2 still protects.
  4. Do **not** enable `logarithmicDepthBuffer` (docs: loses the early fragment test; and it is ignored when reversed depth is on).
- **Expected benefit:** **Estimated impact** — far/near stays ≤ ~10^4 at every zoom level.
- **Risks:** reversed depth on WebGL has only recently stabilised (the forum has bug reports around r182) → test on Safari iOS and Android; if it misbehaves, turn the flag off and keep only steps 1–2. **Floating origin** is reserved for the cluster view (Phase 2, tier B).

### R6 — Procedural shaders, zero-allocation loop, 2 LOD levels (A, 82–85)

- **File:** `packages/galaxy-engine/shaders/*`, `packages/galaxy-engine/renderers/HeroPlanet.tsx`, `packages/galaxy-engine/renderers/Starfield.tsx`.
- **Steps:**
  1. Planet surfaces are fully procedural (language colour + noise by `aSeed`); the MVP loads no textures at all → no need for KTX2.
  2. Discrete LOD, 2 levels: instanced icosphere for every planet; when 1 planet is focused, mount a `HeroPlanet` (separate mesh, more detailed geometry and shader) and hide the corresponding instance. Use hysteresis on the switch (like the `hysteresis` parameter of `THREE.LOD`) to avoid flicker.
  3. Starfield = static `THREE.Points`, generated once from the seed.
  4. No `new Vector3/Matrix4` in `useFrame`; no `setState` in the frame loop (R3F pitfalls).
- **Expected benefit:** **Estimated impact** — 0 texture requests, 0 MB of texture VRAM, no GC pauses caused by the frame loop.
- **Trade-offs:** many-octave noise is expensive on mobile → the octave count is a quality parameter controlled by R3.

### Not recommended for the MVP (tier B/C)

`WebGPURenderer`, `BatchedMesh` for planets, billboard clouds, GPU-driven pipeline, occlusion culling, `three-mesh-bvh`, GPU color picking, spatial hashing, `logarithmicDepthBuffer`, `detect-gpu`, KTX2, OffscreenCanvas worker. A Web Worker for generation is only added once generation is measured at > 50 ms on mobile.

---

## 5. Benchmark plan

**Harness:** an internal route `apps/web/app/bench/page.tsx` takes the query `?n=100|1000|5000&variant=…&seed=…`, generates a synthetic galaxy from a fixed seed (no GitHub calls), runs a fixed 30 s camera path after a 5 s warm-up, then outputs JSON. Run automatically with Playwright (Chromium) for desktop; mobile is measured on real devices via remote debugging (DevTools CPU throttling does not simulate the GPU, so it is used only as a reference).

**Metrics:**

| Metric | How to measure |
|---|---|
| FPS, frame time p50/p95/p99 | `performance.now()` delta between `requestAnimationFrame` calls, excluding warm-up |
| Draw calls, triangles | `renderer.info.render.calls` / `.triangles` |
| GPU memory (estimate) | `renderer.info.memory.geometries/textures` + manual buffer byte calculation (WebGL has no API to query VRAM — MDN) |
| JS heap | `performance.memory.usedJSHeapSize` (Chromium), sampled at start/end to detect leaks |
| Time-to-first-frame | `performance.mark` from mounting `<Canvas>` to the first frame with planets |
| CPU ms per frame | `performance.now()` around the `useFrame` update and around `gl.render` |
| Pick latency | time inside the `raycast` override, 1,000 random picks |

**Matrix:** n ∈ {100, 1,000, 5,000} × devices {desktop dGPU, laptop iGPU, mid-range Android, iPhone} × 5 repetitions, reporting the median, interleaving variant order.

| Experiment | Baseline | Variant A | Variant B | Variant C |
|---|---|---|---|---|
| P1 draw calls | 1 `<mesh>` / planet | `InstancedMesh`, matrix updated on the CPU | `InstancedMesh`, orbits in the vertex shader | drei `<Instances>` |
| P1 LOD | icosphere detail 3 for all | detail 1 | 2 tiers (near = mesh, far = `Points`) | — |
| P2 API | `WebGLRenderer` | `WebGPURenderer` (WebGPU backend) | `WebGPURenderer` + `forceWebGL` | — |
| P3 depth | fixed near/far (0.1 / 1e6) | dynamic near/far | dynamic + `reversedDepthBuffer` | `logarithmicDepthBuffer` |
| P4 picking | default `InstancedMesh.raycast` | ray–sphere override | 1×1 GPU picking | `three-mesh-bvh` |
| P5 quality | dpr = devicePixelRatio, `always` | fixed dpr 1 | `PerformanceMonitor` adaptive | adaptive + `demand` when idle |

P3 additionally measures a quality metric: the number of pixels that differ between 2 consecutive frames while the camera is still (z-fighting = flicker) at 3 zoom levels.

**Pass criteria (proposed, to be adjusted after the first measurement):** desktop n = 1,000: p95 frame time ≤ 16.7 ms; mid-range mobile n = 1,000: p95 ≤ 33 ms once adaptive has stabilised; draw calls ≤ 20; time-to-first-frame ≤ 1 s with cached data; heap does not grow monotonically over 30 s. A variant is only accepted if it beats the baseline by ≥ 10% p95 on at least 2 device types, otherwise the simpler option is kept.

Variants P2-A/B and P4-C/D exist only to validate the "do not use" decisions; they do not need to run before the MVP.

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. "Benchmark" = whether the source contains measurements that this research session was able to read.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Hierarchical geometric models for visible surface algorithms | James H. Clark | 1976 | CACM | N/A (journal) | 839 | 10.1145/360349.360354 (Crossref; S2 returns the DOI of the 1998 reprint) | Not verified | N/A | Not verified | Foundation of LOD and hierarchical culling |
| 2 | A Developer's Survey of Polygonal Simplification Algorithms | David P. Luebke | 2001 | IEEE CG&A | N/A (journal) | 425 | 10.1109/38.920624 | https://doi.org/10.1109/38.920624 | N/A | Not verified | Survey and LOD classification framework |
| 3 | Visual navigation of large environments using textured clusters | Paulo W. C. Maciel, P. Shirley | 1995 | I3D | B | 390 | 10.1145/199404.199420 | https://doi.org/10.1145/199404.199420 | N/A | Not verified | Impostors and cost/benefit-based LOD selection |
| 4 | Billboard clouds for extreme model simplification | Xavier Décoret, F. Durand, F. Sillion, J. Dorsey | 2003 | ACM TOG | N/A (journal) | 238 | 10.1145/1201775.882326 | https://doi.org/10.1145/1201775.882326 | N/A | Not verified | Replaces a mesh with a set of billboards |
| 5 | Inside Geometry Instancing (GPU Gems 2, ch. 3) | Francesco Carucci | 2005 | GPU Gems 2 | N/A (book) | Not verified | N/A | https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-3-inside-geometry-instancing | N/A | Yes (batches/second) | Rationale and techniques for instancing |
| 6 | GPU-Driven Rendering Pipelines | Ulrich Haar, Sebastian Aaltonen | 2015 | SIGGRAPH 2015 course (Advances in Real-Time Rendering) | A* (course) | N/A | N/A | https://advances.realtimerendering.com/s2015/ | N/A | Qualitative only (abstract) | Cluster culling + indirect draw, no CPU needed |
| 7 | Optimized View Frustum Culling Algorithms for Bounding Boxes | Ulf Assarsson, T. Möller | 2000 | J. Graphics Tools | N/A (journal) | 204 | 10.1080/10867651.2000.10487517 | https://doi.org/10.1080/10867651.2000.10487517 | N/A | Not verified | Optimised AABB/OBB frustum culling |
| 8 | Coherent Hierarchical Culling: Hardware Occlusion Queries Made Useful | J. Bittner, M. Wimmer, H. Piringer, W. Purgathofer | 2004 | Computer Graphics Forum | N/A (journal) | 224 | 10.1111/j.1467-8659.2004.00793.x | https://doi.org/10.1111/j.1467-8659.2004.00793.x | N/A | Not verified | Occlusion queries using temporal coherence |
| 9 | CHC++: Coherent Hierarchical Culling Revisited | O. Mattausch, J. Bittner, M. Wimmer | 2008 | Computer Graphics Forum | N/A (journal) | 98 | 10.1111/j.1467-8659.2008.01119.x | https://doi.org/10.1111/j.1467-8659.2008.01119.x | N/A | Not verified | Improvements to CHC |
| 10 | WebGPU: A New Graphic API for 3D WebGIS Applications | Z. Usta | 2024 | ISPRS Archives XLVIII-4/W9-2024 (GeoAdvances 2024), pp. 377–382 | Not verified | 7 | 10.5194/isprs-archives-XLVIII-4-W9-2024-377-2024 | https://isprs-archives.copernicus.org/articles/XLVIII-4-W9-2024/377/2024/ | N/A | Yes (runtime ms, 1–3,000 objects) | WebGPU is 2.5×–3× faster in pure API; the three.js WebGPU renderer is not yet optimised |
| 11 | WebGL vs. WebGPU: A Performance Analysis for Web 3.0 | S. Chickerur, S. Balannavar, P. Hongekar, A. Prerna, S. Jituri | 2024 | Procedia Computer Science | N/A (journal) | 25 | 10.1016/j.procs.2024.03.281 | https://doi.org/10.1016/j.procs.2024.03.281 | Not verified | Not verified (403) | Performance comparison of the two APIs |
| 12 | Optimal depth buffer for low-cost graphics hardware | Eugene Lapidous, Guo-Fang Jiao | 1999 | Workshop on Graphics Hardware | Not verified | 27 | 10.1145/311534.311579 | https://doi.org/10.1145/311534.311579 | N/A | Not verified | Analysis of complementary (reversed) depth |
| 13 | Tightening the Precision of Perspective Rendering | Paul Upchurch, M. Desbrun | 2012 | J. Graphics Tools | N/A (journal) | 8 | 10.1080/2151237X.2012.649987 | https://doi.org/10.1080/2151237X.2012.649987 | N/A | Not verified | Infinite far plane; splitting the projection matrix |
| 14 | Depth Precision Visualized | "Nathan" (NVIDIA DevTech; surname not shown on the page) | Not verified | NVIDIA Developer | N/A | N/A | N/A | https://developer.nvidia.com/content/depth-precision-visualized | N/A | Yes (% depth errors) | Reversed-Z + float depth gives 0% error in the test |
| 15 | Using a floating origin to improve fidelity and performance of large, distributed virtual worlds | S2 lists "C. Thomé" — Not verified | 2005 | Int. Conf. on Cyberworlds | C | 16 | 10.1109/CW.2005.94 | https://doi.org/10.1109/CW.2005.94 | N/A | Not verified | Floating origin |
| 16 | 3D Engine Design for Virtual Globes | Patrick Cozzi, K. Ring | 2011 | CRC Press (book) | N/A (book) | 96 | 10.1201/9781439865583 | https://doi.org/10.1201/9781439865583 | Not verified | Not verified | Camera-relative rendering, depth precision at large scale |
| 17 | A Survey on Bounding Volume Hierarchies for Ray Tracing | D. Meister, S. Ogaki, C. Benthin, M. Doyle, M. Guthe, J. Bittner | 2021 | Computer Graphics Forum | N/A (journal) | 144 | 10.1111/cgf.142662 | https://doi.org/10.1111/cgf.142662 | N/A | Not verified | BVH survey |
| 18 | On fast Construction of SAH-based Bounding Volume Hierarchies | I. Wald | 2007 | IEEE Symp. on Interactive Ray Tracing | Not verified | 277 | 10.1109/RT.2007.4342588 | https://doi.org/10.1109/RT.2007.4342588 | N/A | Not verified | Binned SAH build |
| 19 | Maximizing parallelism in the construction of BVHs, octrees, and k-d trees | Tero Karras | 2012 | HPG | Not in CORE2023 | 308 | 10.2312/EGGH/HPG12/033-037 | https://doi.org/10.2312/EGGH/HPG12/033-037 | N/A | Not verified | Parallel LBVH |
| 20 | Heuristics for ray tracing using space subdivision | John MacDonald, K. Booth (per S2) | 1990 | The Visual Computer | N/A (journal) | 398 | 10.1007/BF01911006 | https://doi.org/10.1007/BF01911006 | N/A | Not verified | Surface Area Heuristic |
| 21 | Improved Computational Methods for Ray Tracing | H. Weghorst, G. Hooper, D. Greenberg | 1984 | ACM TOG | N/A (journal) | 419 | 10.1145/357332.357335 | https://doi.org/10.1145/357332.357335 | N/A | Not verified | Item buffer (precursor of GPU ID picking) |
| 22 | Optimized Spatial Hashing for Collision Detection of Deformable Objects | M. Teschner, B. Heidelberger, M. Müller, D. Pomerantes, M. Gross | 2003 | VMV | Not in CORE2023 | 659 | Not verified | Not verified | N/A | Not verified | Spatial hash grid |
| 23 | GST: GPU-decodable supercompressed textures | P. Krajcevski, S. Pratapa, D. Manocha | 2016 | ACM TOG | N/A (journal) | 8 | 10.1145/2980179.2982439 | https://doi.org/10.1145/2980179.2982439 | Not verified | Not verified | Supercompressed texture decoding on the GPU |

**Official docs & technical sources (not peer-reviewed):**

- three.js docs: `WebGLRenderer`, `WebGPURenderer`, `InstancedMesh`, `BatchedMesh`, `LOD`, `Points`, `KTX2Loader` — https://threejs.org/docs/
- three.js manual, "Picking" — https://threejs.org/manual/pages/picking.html
- three.js Migration Guide — https://github.com/mrdoob/three.js/wiki/Migration-Guide
- R3F: https://r3f.docs.pmnd.rs/advanced/scaling-performance · https://r3f.docs.pmnd.rs/advanced/pitfalls · https://r3f.docs.pmnd.rs/api/canvas
- drei: https://drei.docs.pmnd.rs/performances/performance-monitor · https://drei.docs.pmnd.rs/performances/adaptive-dpr · https://drei.docs.pmnd.rs/performances/instances
- MDN: https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices · https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- web.dev: https://web.dev/blog/webgpu-supported-major-browsers (2025-11-25) · https://web.dev/articles/offscreen-canvas
- Chrome for Developers, "From WebGL to WebGPU" (F. Beaufort, 2023-09-19) — https://developer.chrome.com/blog/from-webgl-to-webgpu (no benchmark figures)
- W3C WebGPU, Candidate Recommendation Draft, 2026-11-16 — https://www.w3.org/TR/webgpu/
- Khronos KTX — https://www.khronos.org/ktx/ (repo: https://github.com/KhronosGroup/KTX-Software)
- web3dsurvey, `EXT_clip_control` — https://web3dsurvey.com/webgl2/extensions/EXT_clip_control
- `gkjohnson/three-mesh-bvh` — https://github.com/gkjohnson/three-mesh-bvh
- `pmndrs/detect-gpu` — https://github.com/pmndrs/detect-gpu
- CORE portal — https://portal.core.edu.au/conf-ranks/

**Community measurements (used as three.js experimental evidence, not peer-reviewed):**

- "WebGPURenderer 2x slower CPU and 5-10x slower first frame than WebGLRenderer on many-mesh scenes (r183)", 2026-05-29 — https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904
- "Three.js plant instancing benchmark: 240 desktop samples", 2026-10-22 — https://discourse.threejs.org/t/three-js-plant-instancing-benchmark-240-desktop-samples-csv-json-and-a-standalone-harness/95719

---

## 7. Limitations of this research

- There are no peer-reviewed measurements for three.js instancing on **mobile**; every mobile expectation is an Estimated impact until the benchmark in section 5 is run.
- The two strongest sources of three.js measurements are forum posts, each from a single desktop machine.
- The full text of most of the classic papers has not been read (only the metadata was verified via S2), so their "Measured gain" column is intentionally left empty.
- The three.js API has not been checked against version-specific documentation; before coding, `reversedDepthBuffer`, the `raycast` signature and `InstancedBufferAttribute` must be re-checked against the pinned three.js version.
