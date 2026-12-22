# 03 — Deterministic Procedural Generation (`packages/galaxy-engine/generators`, `shaders`)

> Ngày research: 2026-12-22. Phạm vi: seeded randomness (JS + GLSL), planet surface noise, atmosphere, galaxy shape, data → visual mapping.
> Repo hiện tại rỗng (greenfield) nên mọi "file/function" bên dưới là **vị trí dự kiến**, không phải code đã tồn tại.
> Quy ước: **"Chưa xác minh được"** = không kiểm chứng được từ nguồn gốc trong phiên này. **"Estimated impact"** = ước lượng của người viết, KHÔNG phải benchmark.
> Citation: **S2** = Semantic Scholar Graph API, **CR** = Crossref `is-referenced-by-count`; cả hai lấy ngày 2026-12-22. S2 trả 429 cho một số paper nên các paper đó chỉ có số CR (thường thấp hơn S2/Google Scholar).
> CORE: tra `portal.core.edu.au/conf-ranks`, source **ICORE2026**. CORE chỉ xếp hạng conference; journal ghi **N/A**.

---

## 1. Problems

| # | Vấn đề | Vì sao quan trọng với GitGalaxy |
|---|--------|-------------------------------|
| P1 | Seeded randomness tất định trong JS và GLSL | Spec yêu cầu cùng repo ID → cùng hành tinh trên mọi lần truy cập, thiết bị, browser. `Math.random()` không seed được; hash kiểu `fract(sin(dot(...)))` phụ thuộc độ chính xác `sin` của từng GPU. |
| P2 | Bề mặt hành tinh procedural trong shader | Cần noise không có seam trên mặt cầu, chi phí đủ thấp cho KPI 60 FPS / 1000+ planets. |
| P3 | Atmosphere + lighting cho hành tinh nhỏ, stylized | Quyết định có cần physically based scattering hay chỉ cần rim Fresnel. |
| P4 | Hình dạng thiên hà | Đặt planet/star theo spiral arm, ổn định khi user thêm repo mới. |
| P5 | Ánh xạ data → biến thị giác | `R = Rmin + k·log10(1+stars)` có đúng về mặt perception không; bảng màu ngôn ngữ phân biệt được và colour-blind safe; brightness encoding. |

---

## 2. Candidate methods

Thang điểm (0–100): Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C < 70. Điểm là đánh giá của người viết dựa trên nguồn đã đọc, không phải số đo.

### P1 — Deterministic PRNG / hash

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (từ nguồn) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **PCG-style integer hash `pcg3d`/`pcg4d` (stateless, counter-based)** dùng chung cho TS và GLSL ES 3.00 `uint` | Jarzynski & Olano, "Hash Functions for GPU Rendering" | JCGT 9(3) | 2020 | N/A (journal) | S2: 13 | Đo >100 biến thể hash; chất lượng = số test TestU01 BigCrush fail (0–160), tốc độ đo trên GTX 1080 / UE 4.19 (median 5 lần chạy). `pcg3d`, `pcg4d` nằm trên Pareto frontier ở đầu chất lượng cao (≈0 test fail theo Figure 2). Kết luận: (N→N) dùng `pcg3d`, `pcg4d` | Vài phép nhân/cộng/xor 32-bit | Thấp (7 dòng) | Có (pcg3d có nguồn gốc Epic Games/UE4 theo bảng 1 của paper) | 90 | **S** |
| xoshiro128\*\*/++ seed bằng SplitMix (stateful stream, chỉ JS) | Blackman & Vigna, "Scrambled Linear Pseudorandom Number Generators"; trang prng.di.unimi.it | ACM TOMS 47(4) | 2021 | N/A (journal) | S2: 191 · CR: 106 | Trang tác giả: xoshiro128++ là "32-bit all-purpose generator", dùng "inside embedded hardware or GPUs"; khuyến nghị SplitMix để khởi tạo state. xoshiro256++ 0.58 ns/64 bit (CPU, số của tác giả) | 4×u32 state | Thấp–TB | Có | 88 | A |
| Philox (counter-based RNG) | Salmon, Moraes, Dror, Shaw, "Parallel random numbers: as easy as 1, 2, 3" | SC'11 | 2011 | A | S2: 370 · CR: 174 | Số liệu chi tiết: Chưa xác minh được (không đọc full text) | Cần 32×32→64 mulhi, khó trong JS/GLSL ES | TB–cao | Có (ngoài web) | 77 | B |
| PCG gốc (LCG 64-bit + permutation) | O'Neill, "PCG: A Family of Simple Fast Space-Efficient Statistically Good Algorithms for RNG" | Tech report HMC-CS-2014-0905 (đã nộp ACM TOMS; trang tác giả không ghi được chấp nhận) | 2014 | N/A | Chưa xác minh được | Chưa xác minh được (chỉ đọc trang mô tả) | Nhân 64-bit → cần BigInt trong JS | TB | Có | 73 | B |
| SplitMix (dùng làm seeder) | Steele, Lea, Flood, "Fast splittable pseudorandom number generators" | OOPSLA 2014 | 2014 | A | CR: 31 · S2: Chưa xác minh được | Theo trang Vigna: SplitMix có failure "Collision (256 GB)" | 64-bit | Thấp | Có (JDK) | 72 | B |
| sfc32 | Không có paper peer-review; nguồn thực hành: `bryc/code` PRNGs.md | — | — | N/A | N/A | Nguồn thứ cấp: "passes PractRand, as well as Crush/BigCrush" | 4×u32 | Thấp | Phổ biến trong JS | 69 | C |
| mulberry32 | Không có paper; `bryc/code` PRNGs.md | — | — | N/A | N/A | Nguồn thứ cấp: state 32-bit, chu kỳ ~4 tỉ, "appears to skip a third of all 32-bit values" | 1×u32 | Rất thấp | Phổ biến | 64 | C |
| `fract(sin(dot(p,k))*43758.5453)` ("trig" hash) | Được đo trong Jarzynski & Olano (hash `trig`, [Rey 1998]) | JCGT | 2020 | N/A | — | Paper: "trig are obviously bad, with visible banding, linear artifacts, and repeated patterns"; Figure 2 đặt `trig` ở vùng >100/160 test BigCrush fail (số chính xác nằm trong supplement — Chưa xác minh được). GLSL ES 3.00 spec §4.5.1: hàm lượng giác có "undefined precision" | Rẻ | Rất thấp | Phổ biến trên Shadertoy | 35 | C |

So sánh ngắn: yêu cầu thật của GitGalaxy là *random access theo (repoId, channel)*, không phải stream dài → hash stateless phù hợp hơn PRNG có state, và là thứ duy nhất chạy **bit-exact** ở cả JS lẫn GLSL (GLSL ES 3.00 §4.1.3: `highp uint` "exactly 32 bits", overflow "wrap"). xoshiro128 chỉ cần khi sau này phải sinh stream dài phía CPU.

### P2 — Planet surface noise

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (từ nguồn) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **3D simplex noise textureless, sample như solid noise trên vị trí object-space của mặt cầu** | McEwan, Sheets, Richardson, Gustavson, "Efficient Computational Noise in GLSL"; code `stegu/webgl-noise` (MIT, 611 stars) | Journal of Graphics Tools 16(2) | 2012 | N/A (journal) | S2: 14 · CR: 7 | Abstract: không dùng texture/LUT, chạy trên WebGL 1.0, hiệu năng "on par with previously presented GPU implementations"; README: texture-based "still up to twice as fast" trên desktop GPU; cần `precision highp float`. Không có số ms/sample | 1 lần gọi ≈ 4 gradient (3D simplex) | Thấp (copy 1 file MIT) | Có | 85 | **A** |
| **fBm (tổng octave) trên noise trên, số octave theo LOD** | Musgrave, Kolb, Mace, "The synthesis and rendering of eroded fractal terrains"; Perlin, "An image synthesizer" | SIGGRAPH '89; SIGGRAPH '85 | 1989; 1985 | A* | S2: 539 · CR: 179; CR: 1346 (S2 Perlin 1985: Chưa xác minh được) | Không có benchmark realtime trong nguồn đã đọc | N octave = N lần noise | Thấp | Có (chuẩn ngành) | 84 | **A** |
| Classic gradient noise cải tiến (quintic fade, 12 gradient) | Perlin, "Improving noise" | ACM TOG (Crossref container; SIGGRAPH 2002) | 2002 | A* (SIGGRAPH) | CR: 279 (S2: Chưa xác minh được) | Lagae survey: Perlin noise không có phân bố Gaussian và "only weakly band-pass" | 8 gradient/sample 3D | Thấp | Có | 83 | A (phương án thay thế) |
| Tiling simplex + flow noise `psrdnoise3` (có analytic derivative) | Gustavson & McEwan, "Tiling Simplex Noise and Flow Noise in Two and Three Dimensions"; `stegu/psrdnoise` (MIT, 335 stars) | JCGT 11(1) | 2022 | N/A | Chưa xác minh được | README: tương thích GLSL 1.20/WebGL 1.0; không có benchmark | ≈ simplex + derivative | Thấp | Có | 80 | A (dùng nếu cần normal từ derivative) |
| Cellular / Worley noise | Worley, "A cellular texture basis function" | SIGGRAPH '96 | 1996 | A* | S2: 396 · CR: 203 | Chưa xác minh được | 3D: duyệt 27 cell lân cận (ước lượng theo thuật toán chuẩn) | TB | Có | 72 | B (để dành cho planet type "crater") |
| Cube-sphere / UV 2D noise | (kỹ thuật phổ biến) — Lagae et al. survey §5 | CGF 29(8) | 2010 | Chưa xác minh được (Eurographics/CGF không thấy trong ICORE2026) | S2: 234 · CR: 180 | Survey: parametrization gây distortion và "cannot hide the seams"; solid noise thì "simple, memory consumption remains low" | 2D rẻ hơn 3D | TB–cao (xử lý seam) | Có | 62 | C |
| Domain warping `f(p + fbm(p + fbm(p)))` | Inigo Quilez, "Domain warping" (nguồn thực hành, không peer-review) | — | — | N/A | N/A | Không có số đo; theo code bài viết cần 3–5 lần fBm | 3–5× fBm | Thấp | Có (demoscene) | 54 | C cho MVP |
| Wavelet noise | Cook & DeRose, "Wavelet noise" | ACM TOG (SIGGRAPH 2005) | 2005 | A* (SIGGRAPH) | CR: 110 (S2: Chưa xác minh được) | Lagae survey: wavelet noise "generally slower than Perlin noise" (so sánh chủ quan của survey) | Cần noise tile precompute | Cao | Offline (film) | 58 | C |
| Gabor noise (sparse Gabor convolution) | Lagae, Lefebvre, Drettakis, Dutré, "Procedural noise using sparse Gabor convolution" | ACM TOG (SIGGRAPH 2009) | 2009 | A* (SIGGRAPH) | CR: 111 (S2: Chưa xác minh được) | Survey: sparse convolution noise "remain slower for acceptable quality levels" | Nhiều kernel/sample | Cao | Hạn chế | 56 | C |

### P3 — Atmosphere / lighting

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (từ nguồn) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Rim Fresnel kiểu Schlick `(1 − N·V)^p` trên shell additive + wrapped diffuse cho terminator** | Schlick, "An Inexpensive BRDF Model for Physically-based Rendering" (nguồn của xấp xỉ Fresnel; paper KHÔNG nói về atmosphere) | CGF 13(3) | 1994 | Chưa xác minh được | S2: 674 · CR: 357 | Không có benchmark cho use case này | 1 dot + 1 pow / fragment | Rất thấp | Có (phổ biến trong game/web 3D) | 85 | **A** |
| Scattering trong vertex shader không LUT | O'Neil, "Accurate Atmospheric Scattering", GPU Gems 2 ch. 16 | Sách (NVIDIA/Addison-Wesley) | 2005 | N/A | Chưa xác minh được | Chương sách: giảm xuống khoảng "2 x 3 x 5 x (1 + 1), or 60" phép tính/vertex; chạy được trên Shader Model 2.0; không nêu FPS cho bản GPU | 60 phép tính/vertex | TB | Có (cũ) | 68 | C |
| Precomputed Atmospheric Scattering (LUT 4D) | Bruneton & Neyret; code `ebruneton/precomputed_atmospheric_scattering` (có demo WebGL2) | CGF 27(4) (EGSR 2008) | 2008 | Chưa xác minh được | CR: 71 (S2: Chưa xác minh được) | Kích thước LUT / ms: Chưa xác minh được | LUT precompute **cho mỗi bộ tham số atmosphere** | Cao | Có (engine lớn) | 67 | C |
| Sky & atmosphere LUT scalable | Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" | CGF 39(4) (EGSR 2020) | 2020 | Chưa xác minh được | S2: 22 · CR: 16 | Chưa xác minh được (PDF > giới hạn fetch) | Nhiều LUT + ray march | Cao | Có (UE4, theo tiêu đề/tác giả) | 70 | B |
| Tích phân scattering gốc | Nishita, Sirai, Tadamura, Nakamae, "Display of the earth taking into account atmospheric scattering" | SIGGRAPH '93 | 1993 | A* | S2: 220 · CR: 93 | Offline | Tích phân kép / pixel | Cao | Nền tảng lý thuyết | 60 | C |

**Trả lời câu hỏi "physically based scattering có đáng không?"** — Không cho MVP. Lý do: (1) các phương pháp LUT precompute theo *một* bộ tham số khí quyển; GitGalaxy có 1000+ hành tinh với tham số khác nhau (suy luận từ thiết kế của Bruneton/Hillaire, chưa đo); (2) hành tinh stylized, phần lớn chỉ chiếm vài chục pixel; (3) solo dev, 30 ngày. O'Neil chỉ đáng xem lại ở Phase 3 cho *một* hành tinh đang được focus.

### P4 — Galaxy shape / starfield

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (từ nguồn) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Logarithmic spiral arm `r = a·e^{bθ}` + scatter Gaussian quanh arm + phân bố bán kính exponential disc** | Cơ sở thiên văn: Freeman, "On the Disks of Spiral and S0 Galaxies" (đĩa exponential); log-spiral là mô hình arm chuẩn mà Ringermacher & Mead dùng làm đối chứng | ApJ 160 | 1970 | N/A | S2: 1701 · CR: 1784 | Không có benchmark graphics | O(N), closed-form | Rất thấp | Có (cách làm phổ biến) | 82 | **A** |
| **Vogel golden-angle spiral `θ_i = i·137.5°, r = c·√i`** cho phân bố đều không chồng lấn (core/bulge, fallback khi ít repo) | Vogel, "A better way to construct the sunflower head" | Mathematical Biosciences 44 | 1979 | N/A | S2: 391 · CR: 325 | — | O(N) | Rất thấp | Có | 82 | **A** |
| Công thức Ringermacher–Mead `r(φ) = A / log(B·tan(φ/2N))` (có bar) | Ringermacher & Mead, "A new formula describing the scaffold structure of spiral galaxies" | MNRAS 397(1) | 2009 | N/A | S2: 32 · CR: 32 | Abstract: so pitch với Hubble type trên 21 thiên hà; N điều khiển độ chặt, B điều khiển bar/bulge | O(N) | Thấp–TB | Ít dùng trong graphics | 73 | B (Phase 3: đa dạng hình thái) |
| Poisson disk sampling (khoảng cách tối thiểu giữa planet) | Bridson, "Fast Poisson disk sampling in arbitrary dimensions" | SIGGRAPH 2007 sketches | 2007 | A* (SIGGRAPH; sketch, không phải full paper) | S2: 747 · CR: 416 | O(N) theo tiêu đề/abstract; số đo: Chưa xác minh được | O(N) | TB | Có | 78 | B (N ≤ ~1000 thì rejection đơn giản là đủ) |
| Density wave (quỹ đạo ellipse xoay dần) | Lin & Shu, "On the Spiral Structure of Disk Galaxies" (lý thuyết gốc); bản procedural phổ biến là blog, không peer-review | ApJ 140 | 1964 | N/A | S2: 908 · CR: 986 | — | Animate N quỹ đạo/frame | Cao | Demo | 65 | C |

### P5 — Data → visual variables

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (từ nguồn) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Size: log radius `R = Rmin + k·log10(1+stars)` + clamp + legend + số chính xác khi hover** | Cleveland & McGill, "Graphical Perception…"; Stevens, "On the psychophysical law" | JASA 79(387); Psychological Review 64(3) | 1984; 1957 | N/A | S2: 2052 · CR: 1281; S2: 3593 · CR: 2647 | Cleveland–McGill: thứ tự độ chính xác thường được tóm tắt là position → length/angle → **area → volume** → shading/saturation (đọc qua nguồn thứ cấp; không đọc full text) | 0 | Rất thấp | Có | 80 | **A** |
| Size: power-law radius (`r ∝ v^0.5` area-true; Flannery ≈ `v^0.57`) | Flannery, "The relative effectiveness of some common graduated point symbols…" | Canadian Cartographer / Cartographica 8(2) | 1971 | N/A | S2: 128 · CR: 79 | Exponent 0.57: chỉ thấy ở nguồn thứ cấp; số trong paper gốc **Chưa xác minh được** | 0 | Rất thấp | Có (cartography) | 68 | C cho GitGalaxy (xem lý do dưới) |
| **Colour: bảng màu định tính colour-blind safe Okabe–Ito (8 màu) cho "colour-blind mode"** | Okabe & Ito, "Color Universal Design (CUD)" (web, 2002/2008); Wong, "Points of view: Color blindness" | Trang tác giả; Nature Methods 8(6) | 2008; 2011 | N/A | Wong — S2: 311 · CR: 357 | Trang Okabe–Ito liệt kê: vermilion, yellow, bluish green, sky blue, blue, reddish purple, orange (+ black). Giá trị RGB đầy đủ nằm trong hình/bảng — **Chưa xác minh được** trong phiên (Nature paywall) | 0 | Rất thấp | Có | 84 | **A** |
| **Colour: giữ hue GitHub Linguist, chuẩn hoá L/C trong OKLCH** (bảng global cố định) | Ottosson, "A perceptual color space for image processing" (blog, không peer-review); W3C CSS Color 4 định nghĩa `oklab()/oklch()`; `github-linguist/linguist` `languages.yml` (field `color`, optional) | Blog; W3C Candidate Recommendation Draft | 2020 | N/A | N/A | Bài của tác giả: hue RMS 0.49 (Oklab) vs 0.69 (CIELAB) vs 0.59 (CAM16-UCS); lightness RMS 0.20 vs 1.70 (CIELAB). Số do chính tác giả công bố | 0 runtime (precompute) | Thấp | Có (CSS, Photoshop, Unity theo tác giả) | 80 | **A** (điểm khoa học thấp, điểm adoption cao) |
| Colour: ColorBrewer qualitative schemes | Harrower & Brewer, "ColorBrewer.org: An Online Tool for Selecting Colour Schemes for Maps" | The Cartographic Journal 40(1) | 2003 | N/A | S2: 1375 · CR: 920 | Chưa xác minh được (số lớp tối đa / cờ colour-blind safe không đọc trực tiếp) | 0 | Rất thấp | Có | 79 | B |
| Colour: palette sinh tự động theo khoảng cách CIELAB | Glasbey et al., "Colour displays for categorical images"; Gramazio, Laidlaw, Schloss, "Colorgorical" | Color Research & Application 32(4); IEEE TVCG 23(1) | 2007; 2017 | N/A | S2: 43 · CR: 42; S2: 167 · CR: 149 | Chưa xác minh được | Precompute | TB | Có (tool) | 74 | B |
| Giới hạn số màu phân biệt nhanh | Healey, "Choosing effective colours for data visualization" | IEEE Visualization '96 | 1996 | A (IEEE VIS) | S2: 356 · CR: 130 | Con số giới hạn cụ thể: **Chưa xác minh được** trong phiên | — | — | — | (bằng chứng hỗ trợ) | — |
| Crowdsourced replication | Heer & Bostock, "Crowdsourcing graphical perception" | CHI 2010 | 2010 | A* | S2: 968 · CR: 589 | Abstract: "We replicate previous studies of spatial encoding and luminance contrast"; có thí nghiệm mới về rectangular area | — | — | — | (bằng chứng hỗ trợ) | — |

Vì sao log thắng power-law ở đây: stars trên GitHub trải từ 0 đến hàng trăm nghìn. Với `r ∝ √stars`, tỉ lệ bán kính giữa repo 400k sao và repo 1 sao là ~632:1; với `∛stars` là ~74:1 (tính số học, không phải số đo) — cả hai đều không render được trong cùng một scene. Log nén dải này về ~5.6 đơn vị. Cái giá: **người xem không thể đọc tỉ lệ từ kích thước** (và trong 3D perspective, size còn lẫn với depth). Vì vậy size chỉ nên coi là kênh *ordinal*, và con số chính xác phải có ở label/tooltip.

---

## 3. Verification log

| Nguồn | Cách kiểm chứng | Kết quả |
|---|---|---|
| 30 DOI trong mục References | Crossref REST API `api.crossref.org/works/{doi}` | Khớp title / authors / year / container cho toàn bộ 30 DOI. |
| Citation count | Semantic Scholar `graph/v1/paper/batch` (2026-12-22) | Trả về 25/32 bản ghi; Musgrave 1989 lấy được sau qua endpoint search (S2 ghi DOI proceedings 10.1145/74333.74337). Không trả: Steele 2014, Perlin 1985, Perlin 2002, Lagae 2009 (Gabor), Cook & DeRose 2005, Bruneton & Neyret 2008, Gustavson & McEwan 2022, O'Neill 2014 → S2 "Chưa xác minh được", dùng số Crossref nếu có. Endpoint search của S2 bị 429 gần như liên tục. |
| Jarzynski & Olano 2020 | Tải PDF chính thức `jcgt.org/published/0009/03/02/paper.pdf`, đọc text | Xác nhận: TestU01 BigCrush 160 test; GTX 1080 + UE 4.19, 1280×720, median 5 lần; code `pcg3d`/`pcg4d`; danh sách khuyến nghị ở §7. Số chính xác từng hash nằm trong supplement — **chưa đọc**. Code `pcg` 1→1 nằm ngoài phần đã đọc — **chưa xác minh**, nên tài liệu này chỉ dùng `pcg3d`. JCGT không cấp DOI (không thấy DOI). |
| GLSL ES 3.00 spec (Khronos registry PDF) | Đọc text §4.1.3, §4.5.1 | "Highp unsigned integers have exactly 32 bits of precision"; overflow "wrap"; `a+b, a-b, a*b` "Correctly rounded"; hàm lượng giác "undefined precision". |
| xoshiro / SplitMix | Trang tác giả `prng.di.unimi.it` | Xác nhận khuyến nghị và bảng tốc độ. Trang không dùng từ "BigCrush" cho xoshiro256++ (chỉ nói "pass all tests we are aware of"). |
| PCG (O'Neill) | `pcg-random.org/paper.html` | Tech report HMC-CS-2014-0905; đã nộp TOMS, trang không ghi được chấp nhận → coi là **không peer-review**. |
| mulberry32 / sfc32 | `github.com/bryc/code` PRNGs.md | Nguồn thực hành, không phải paper. |
| webgl-noise / psrdnoise | README GitHub + arXiv 1204.1461 | MIT; 611 / 335 stars (2026-12-22); yêu cầu `highp`; **không có số benchmark** trong README hay abstract. |
| Lagae et al. survey 2010 | Đọc PDF (bản tác giả, scribblethink.org) | Xác nhận các trích dẫn về tốc độ (ghi rõ là "subjective comparison") và solid noise vs. parametrization. |
| O'Neil GPU Gems 2 ch.16 | Trang NVIDIA developer | Xác nhận 60 phép tính/vertex, SM 2.0; không có FPS cho bản GPU. |
| Bruneton & Neyret | Trang `ebruneton.github.io/precomputed_atmospheric_scattering` | Xác nhận có bản WebGL2; license và kích thước LUT **chưa xác minh**. |
| Hillaire 2020 | Crossref + S2 | Metadata khớp; nội dung/benchmark **chưa xác minh** (PDF quá lớn để fetch). |
| Ringermacher & Mead 2009 | Trang MNRAS (OUP) | Xác nhận công thức, vai trò A/B/N, 21 thiên hà. |
| Oklab | Bài gốc của Ottosson + W3C CSS Color 4 (CR Draft) | Xác nhận số RMS (do tác giả tự công bố) và `oklab()/oklch()` trong spec. Không peer-review. |
| Okabe–Ito | `jfly.uni-koeln.de/color/` | Xác nhận tác giả, ngày, tên màu. Giá trị RGB đầy đủ nằm trong ảnh → **chưa xác minh**; Wong 2011 bị paywall. |
| Linguist colours | `languages.yml` (raw GitHub) | `color` là field optional; thấy JavaScript `#f1e05a`, Java `#b07219`, C `#555555`, C++ `#f34b7d`, Go `#00ADD8`. Python/TypeScript/Rust nằm ngoài phần đã đọc. |
| Cleveland & McGill 1984; Stevens 1957; Flannery 1971 | Crossref (metadata) + nguồn thứ cấp cho nội dung | Metadata khớp. Thứ tự perceptual task, exponent Stevens cho area, exponent Flannery 0.57: **chỉ có nguồn thứ cấp**, không đọc full text. |
| CORE rank | `portal.core.edu.au/conf-ranks`, source ICORE2026 | SIGGRAPH A*, SIGGRAPH Asia A*, CHI A*, OOPSLA A, SC A, IEEE VIS A. Eurographics / EGSR: tìm không ra bản ghi → "Chưa xác minh được". |
| Liên kết TOG ↔ SIGGRAPH (Perlin 2002, Cook 2005, Lagae 2009) | Crossref chỉ ghi container "ACM Transactions on Graphics" | Việc đây là SIGGRAPH proceedings issue **không được kiểm chứng độc lập** trong phiên; CORE A* ghi theo giả định đó. |
| Port TypeScript của `pcg3d` | Chạy Node: 200 000 input ngẫu nhiên so với reference BigInt (số học mod 2³² đúng theo code trong paper) | Khớp 100%. Golden vector ở §5 sinh từ port này, **không phải** từ reference của tác giả. |
| three.js / R3F hỗ trợ WebGL2 mặc định, `highp` trong fragment shader ES 3.00 | Không kiểm tra | **Chưa xác minh được** — phải kiểm khi dựng renderer. |

---

## 4. Recommended methods + repo mapping

Chỉ gồm tier S/A. Thứ tự = thứ tự nên làm.

### R1 — Một hàm hash duy nhất `pcg3d` cho cả TS và GLSL (Score 90, S)

**Problem.** Cần random tất định theo `(repoId, channel)`, giống nhau trên mọi máy. Hash dựa trên `sin` không đảm bảo điều đó (precision không xác định theo spec).

**Evidence.** Jarzynski & Olano 2020: `pcg3d` trên Pareto frontier chất lượng/tốc độ; GLSL ES 3.00: `highp uint` đúng 32 bit, wrap khi overflow; phép `+ − ×` float "correctly rounded".

**Vị trí dự kiến.**
- `packages/galaxy-engine/generators/seed.ts`: `pcg3d(x, y, z)`, `seedFromRepoId(id)`, `rand01(seed, channel)`.
- `packages/galaxy-engine/shaders/lib/hash.glsl`: `uvec3 pcg3d(uvec3 v)`, `float u01(uint x)`.
- `packages/galaxy-schema/`: type `Seed = readonly [lo: number, hi: number]` (hai u32).

**Implementation steps.**
1. GLSL (WebGL2 / `#version 300 es`), đúng theo paper:
   ```glsl
   uvec3 pcg3d(uvec3 v) {
     v = v * 1664525u + 1013904223u;
     v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
     v ^= v >> 16u;
     v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
     return v;
   }
   float u01(uint x) { return float(x >> 8u) * (1.0 / 16777216.0); } // 24 bit: biểu diễn chính xác trong float32
   ```
2. TypeScript: cùng thuật toán với `Math.imul` và `>>> 0` (đã kiểm với reference BigInt, xem §3).
3. `seedFromRepoId(id)`: `lo = id >>> 0`, `hi = Math.floor(id / 2**32)` — repo ID của GitHub là số nguyên có thể vượt 2³² nên không được ép thẳng về u32. `rand(seed, channel) = pcg3d(lo, hi, channel)`; mỗi tham số (planet type, số moon, axial tilt, noise offset…) dùng một `channel` cố định khai báo trong một `enum` — **không bao giờ đánh số lại** channel đã phát hành.
4. Mọi quyết định **rời rạc** (planet type, có ring hay không, số moon, palette) tính ở CPU bằng số nguyên rồi truyền xuống shader qua instanced attribute. Shader chỉ làm phần liên tục (noise), nơi sai lệch float ở mức ULP không nhìn thấy được.
5. Ghi `GENERATOR_VERSION` vào schema; đổi thuật toán = tăng version (nếu không thì "cùng repo luôn giống nhau" sẽ vỡ âm thầm).

**Expected benefit.** Bit-exact giữa browser/GPU cho mọi tham số rời rạc (suy ra từ spec, cần golden test xác nhận). Một thuật toán thay vì hai (PRNG JS + hash GLSL) — *Estimated impact*: ít code và ít chỗ lệch hơn.

**Risks / trade-offs.** Cần WebGL2 (`uint`, bitwise) — WebGL1 không có; driver có thể sai lệch so với spec (phải test thật). `pcg3d` không phải CSPRNG (không cần). Nếu sau này cần stream dài phía CPU, thêm xoshiro128\*\* seed bằng output của `pcg3d` (tier A, chưa cần cho MVP).

**Test.** Xem §5.1.

### R2 — 3D simplex noise (textureless) + fBm, sample trên object-space sphere (Score 85 / 84, A)

**Problem.** Bề mặt hành tinh không seam, rẻ, tất định.

**Evidence.** McEwan et al. 2012 (không texture/LUT, chạy WebGL); Lagae et al. 2010 (solid noise: đơn giản, ít bộ nhớ; parametrization không giấu được seam); Musgrave et al. 1989 / Perlin 1985 (fBm).

**Vị trí dự kiến.**
- `packages/galaxy-engine/shaders/lib/snoise3.glsl` (copy từ `stegu/webgl-noise`, MIT, giữ header license).
- `packages/galaxy-engine/shaders/lib/fbm.glsl`: `float fbm(vec3 p, int octaves)`.
- `packages/galaxy-engine/shaders/planet.frag.glsl`: `surfaceColor()`.
- `packages/galaxy-engine/generators/planet.ts`: `planetParams(seed)` → `{ noiseOffset: vec3, frequency, octaves, type, … }`.

**Implementation steps.**
1. Trong `planet.vert.glsl` truyền `vObjPos = normalize(position)` (vị trí trên unit sphere). Fragment gọi `fbm(vObjPos * freq + noiseOffset, octaves)`. Vì là hàm 3D liên tục nên không có seam, không cần UV.
2. `noiseOffset` = 3 giá trị `u01` từ `pcg3d(seed, CH_NOISE)` nhân với một hằng số nhỏ (ví dụ ≤ 64) để giữ precision float — giá trị cụ thể cần thử.
3. `precision highp float;` bắt buộc (README webgl-noise).
4. Octave theo LOD, truyền qua instanced attribute hoặc uniform theo nhóm LOD: far = 0 octave (chỉ màu phẳng + rim), mid = 2, near = 4–5. Chỉ số ngưỡng khoảng cách là tham số cần tune.
5. Màu: `mix` giữa 2–3 màu palette của planet (lấy từ R5) theo giá trị fBm; "dead planet" (archived) = giảm chroma + không emissive.
6. Normal: MVP dùng normal hình cầu (không bump). Nếu cần bump thì chuyển sang `psrdnoise3` (có analytic derivative) thay vì finite difference.

**Expected benefit.** *Estimated impact*: chi phí fragment tỉ lệ với số pixel hành tinh phủ × số octave, không tỉ lệ với số hành tinh; với LOD ở bước 4 phần lớn 1000 hành tinh chạy shader gần như miễn phí. Chưa có số đo — phải benchmark (§5.2).

**Risks / trade-offs.** Simplex 3D của webgl-noise dùng permutation bằng float `mod 289` → pattern lặp chu kỳ 289 và phụ thuộc `highp`; trên GPU mobile cũ có thể sai. Phương án dự phòng (tier A): gradient noise kiểu Perlin 2002 với lattice hash bằng `pcg3d` số nguyên — tất định chặt hơn, đổi lại 8 hash/sample. Không làm domain warping / Worley / Gabor trong MVP (tier B–C).

### R3 — Rim Fresnel + wrapped diffuse thay cho scattering vật lý (Score 85, A)

**Problem.** Cần "khí quyển" đẹp cho hành tinh nhỏ với chi phí gần bằng 0.

**Evidence.** Xấp xỉ Fresnel của Schlick 1994 (dạng `(1 − cosθ)^5`); so sánh chi phí với O'Neil (60 phép tính/vertex), Bruneton/Hillaire (LUT theo từng bộ tham số). Lưu ý trung thực: không có paper nào đo chất lượng cảm nhận của rim-glow so với scattering cho hành tinh stylized — đây là quyết định kỹ thuật, không phải kết quả khoa học.

**Vị trí dự kiến.** `packages/galaxy-engine/shaders/atmosphere.frag.glsl` (shell), `shaders/planet.frag.glsl` (`lighting()`), `renderers/PlanetInstances.tsx`.

**Implementation steps.**
1. Shell: sphere scale ~1.05–1.15, `side: BackSide`, additive blending, `depthWrite: false`. `alpha = pow(1.0 - abs(dot(N, V)), p) * intensity`, màu = màu atmosphere từ seed.
2. Nhân thêm `smoothstep(-0.2, 0.3, dot(N, L))` để rim chỉ sáng phía có sao chiếu.
3. Bề mặt: `diffuse = clamp((dot(N,L) + w) / (1.0 + w), 0, 1)` (wrap `w` ≈ 0.2–0.4, tune bằng mắt).
4. LOD: far không vẽ shell.

**Expected benefit.** *Estimated impact*: +1 draw call instanced cho toàn bộ shell near/mid, vài phép tính/fragment.

**Risks.** Không đúng vật lý (không có sunset đỏ, không có aerial perspective). Additive blending + nhiều shell chồng nhau gây overdraw → giới hạn shell cho LOD near/mid.

### R4 — Log-spiral arm + exponential radius, vị trí chỉ phụ thuộc repo (Score 82, A); Vogel spiral cho core/fallback (82, A)

**Problem.** Thiên hà phải trông như spiral galaxy, planet không chồng nhau, và **thêm repo mới không làm xê dịch các planet cũ**.

**Evidence.** Freeman 1970 (đĩa exponential); log-spiral là mô hình arm chuẩn (Ringermacher & Mead dùng làm baseline); Vogel 1979 (phân bố đều theo golden angle). Không có paper graphics peer-review nào benchmark "procedural galaxy cho data viz" — bằng chứng ở đây là mô hình thiên văn + độ đơn giản.

**Vị trí dự kiến.** `packages/galaxy-engine/generators/galaxy.ts`: `planetPosition(seed, galaxyParams)`, `starfield(galaxySeed, n)`; `packages/galaxy-engine/algorithms/layout.ts`: `resolveOverlaps()`.

**Implementation steps.**
1. Tham số thiên hà (số arm 2–4, pitch `b`, bán kính) sinh từ **user ID** qua `pcg3d`.
2. Mỗi planet: `arm = hash % nArms`; `t = u01(hash)` → `r` theo phân bố exponential cắt cụt (inverse CDF); `θ = ln(r/a)/b + arm·2π/nArms + jitter Gaussian`; `y` = jitter nhỏ theo độ dày đĩa. Tất cả lấy từ `pcg3d(repoSeed, CH_POS_*)` → vị trí là hàm thuần của `(repoId, userId)`.
3. Chống chồng lấn: sắp theo `repoId` tăng dần (repo cũ trước), duyệt tuần tự; planet nào va chạm thì thử lại với `attempt + 1` làm thêm input hash (tối đa k lần). Vì repo cũ được đặt trước, thêm repo mới không đẩy repo cũ. N ≤ ~1000 nên uniform grid hoặc O(N²) đều đủ; không cần Bridson.
4. Starfield nền: `THREE.Points`, vị trí từ `pcg3d(galaxySeed, i, CH_STAR)`; 70–80% theo arm, phần còn lại halo đều. Core/bulge hoặc user < ~8 repo: dùng Vogel `θ_i = i·2.39996 rad`, `r = c·√i`.
5. Không animate quỹ đạo kiểu density wave trong MVP; chỉ xoay cả thiên hà như rigid body.

**Expected benefit.** Layout ổn định theo thời gian (tính chất thiết kế, kiểm bằng test §5.1). *Estimated impact*: O(N) sinh vị trí, < 1 ms cho 1000 planet trên CPU — chưa đo.

**Risks.** Repo bị xoá/chuyển private làm thay đổi kết quả chống chồng lấn của các repo đứng sau nó. Vị trí là ngẫu nhiên nên **không mã hoá dữ liệu** (bỏ phí kênh position — kênh chính xác nhất theo Cleveland–McGill); nếu muốn, map `created_at` → bán kính (bất biến theo thời gian) thay cho `u01`.

### R5 — Mapping: log size + bảng màu ngôn ngữ global chuẩn hoá OKLCH + colour-blind mode Okabe–Ito (Score 80 / 80 / 84, A)

**Problem.** Size và màu phải đọc được, công bằng về perception, dùng được cho người mù màu, và vẫn tất định (cùng ngôn ngữ = cùng màu ở mọi thiên hà).

**Evidence.** Cleveland & McGill 1984 / Heer & Bostock 2010 (area, volume kém chính xác hơn position/length); Stevens 1957 (power law); Okabe & Ito 2008, Wong 2011 (palette CVD-safe); Ottosson 2020 + CSS Color 4 (OKLCH); Linguist `languages.yml`.

**Vị trí dự kiến.** `packages/galaxy-engine/generators/mapping.ts`: `planetRadius(stars)`, `planetEmissive(stars)`, `languageColor(lang, mode)`; `packages/galaxy-schema/language-colors.json` (bảng sinh sẵn, commit vào repo); script sinh bảng trong `packages/galaxy-schema/scripts/`.

**Implementation steps.**
1. Size: giữ công thức spec `R = Rmin + k·log10(1 + stars)`, clamp `Rmax`. Thêm legend 3–4 mốc (1, 100, 10k, 100k★) và luôn hiện số sao chính xác khi hover/focus.
2. Brightness: `emissive = e0 + e1·log10(1+stars)`, clamp. Đây là redundant encoding với size (cùng biến) — chấp nhận được, nhưng đừng dùng brightness cho một biến *khác*, vì luminance là kênh kém chính xác nhất và sẽ bị bloom/tone mapping làm méo.
3. Colour mặc định: build-time, lấy `color` từ Linguist → chuyển sang OKLCH → **giữ hue**, kẹp `L` và `C` vào một dải cố định cho nền tối (dải cụ thể cần tune + kiểm contrast). Ngôn ngữ không có `color`: hue = `u01(hash(tên))·360`. Kết quả là bảng global tĩnh → tất định.
4. Colour-blind mode (toggle): 7 ngôn ngữ phổ biến nhất (danh sách cố định trong schema) → 7 màu Okabe–Ito; còn lại → xám trung tính. Lấy hex từ bảng trong Wong 2011 và kiểm lại trước khi commit (chưa xác minh trong phiên).
5. Không bao giờ để màu là kênh duy nhất: tên ngôn ngữ luôn có trong tooltip/HUD/legend.
6. Để lightness cho dữ liệu (stars/archived), hue cho ngôn ngữ — hai kênh không giẫm lên nhau.

**Expected benefit.** *Estimated impact*: dải stars 0 → 10⁵⁺ hiển thị được trong một scene; màu nhất quán giữa các thiên hà; có đường dùng cho người CVD.

**Risks / trade-offs.** Log size không cho phép so sánh tỉ lệ ("gấp đôi sao" không trông gấp đôi). Hàng trăm ngôn ngữ thì không palette nào phân biệt hết được — hue Linguist chỉ đảm bảo *nhận diện quen thuộc*, không đảm bảo *phân biệt*. Oklab không peer-review (bù lại là chuẩn W3C). Chuẩn hoá L/C làm màu lệch so với màu GitHub gốc.

### Không khuyến nghị (tier B/C)

`fract(sin())` hash, mulberry32, sfc32, PCG 64-bit gốc, Philox (P1); cube-sphere UV noise, domain warping, wavelet, Gabor, Worley cho MVP (P2); O'Neil, Bruneton–Neyret, Hillaire, Nishita (P3); density-wave animation, Bridson, Ringermacher–Mead cho MVP (P4); power-law/Flannery radius, palette sinh tự động (P5).

---

## 5. Benchmark / test plan

### 5.1 Determinism (golden tests)

| Test | Cách làm | Pass khi |
|---|---|---|
| Unit (Vitest, `generators/seed.test.ts`) | So `pcg3d` với golden vector: `pcg3d(0,0,0) = [2611992518, 2833812075, 1058359340]`, `pcg3d(1,2,3) = [4204755366, 1223881804, 1500469937]` (sinh từ port TS đã kiểm với reference BigInt) | Bằng tuyệt đối |
| Property | 10⁵ input ngẫu nhiên: port `Math.imul` == reference BigInt | 0 sai lệch |
| CPU ↔ GPU | Shader test render `pcg3d(uvec3(gl_FragCoord.xy, k))` ra target `RGBA8`/`R32UI`, `readPixels`, so với TS | Bằng tuyệt đối từng bit |
| Cross-browser / GPU | Playwright trên Chromium, Firefox, WebKit + ít nhất 1 Android và 1 iOS thật (GPU: Apple, Adreno/Mali, Intel, NVIDIA/AMD). Chạy test CPU↔GPU ở trên | Bằng tuyệt đối cho hash; với ảnh planet (noise float) dùng ngưỡng: sai lệch tối đa mỗi kênh ≤ 2/255 — ngưỡng đề xuất, cần hiệu chỉnh |
| Snapshot tham số | `planetParams(seedFromRepoId(id))` cho ~50 repo ID cố định (gồm ID > 2³²) → JSON snapshot commit vào repo | Không đổi trừ khi tăng `GENERATOR_VERSION` |
| Ổn định layout | Sinh layout cho N repo, thêm 1 repo ID lớn hơn, sinh lại | Vị trí N repo cũ không đổi |
| Chất lượng thống kê (tuỳ chọn) | Xuất stream `pcg3d(seed, i, ch)` → PractRand/TestU01 SmallCrush chạy local | Không fail ở kích thước mẫu thực dùng (≪ 2³² giá trị) |

### 5.2 Shader cost

Baseline và các biến thể, đo trên cùng scene 1000 planet instanced, 1080p, DPR 1 và 2:

| Variant | Mô tả |
|---|---|
| Baseline | Planet màu phẳng, không noise, không atmosphere |
| A | + fBm simplex 3D, 5 octave cho mọi planet (worst case) |
| B | A + LOD octave (0/2/5) |
| C | B + atmosphere shell (near/mid) |
| D | B nhưng gradient noise + lattice hash `pcg3d` (phương án dự phòng determinism) |

Metric: frame time P50/P95/P99 (ms) qua `EXT_disjoint_timer_query_webgl2` khi có, nếu không thì `performance.now()` quanh `renderer.render` + rAF delta; số draw call và triangle (`renderer.info`); bộ nhớ GPU ước lượng. Thiết bị: 1 laptop iGPU, 1 desktop dGPU, 1 mobile tầm trung. Mục tiêu: P95 ≤ 16.6 ms ở variant C. Thêm 1 phép đo "planet phủ kín màn hình" (zoom sát) vì đó là worst case fragment.

### 5.3 Perceptual checks

- CVD: chạy bảng màu qua simulator deuteranopia/protanopia/tritanopia; tính ΔE (OKLab) nhỏ nhất giữa mọi cặp trong palette colour-blind mode. Ngưỡng đề xuất cần hiệu chỉnh bằng mắt.
- Contrast: mỗi màu ngôn ngữ so với nền (WCAG contrast cho label/legend).
- Size: kiểm `Rmax/Rmin` và việc planet 0★ vẫn click được (hit target tối thiểu).
- User test nhỏ (5 người): "repo nào nhiều sao hơn?" trên 10 cặp — ghi tỉ lệ đúng; nếu thấp ở các cặp gần nhau, đó là giới hạn dự kiến của log + 3D, bù bằng label.

---

## 6. References

Citation lấy ngày 2026-12-22. "S2 —" = Semantic Scholar không trả kết quả (Chưa xác minh được). Benchmark chỉ ghi khi đọc được từ nguồn.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub / code | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Hash Functions for GPU Rendering | M. Jarzynski, M. Olano | 2020 | JCGT 9(3), 21–38 | N/A | S2: 13 | N/A | https://jcgt.org/published/0009/03/02/ | Supplement + Shadertoy (link trong paper; chưa mở) | TestU01 BigCrush (160 test) + thời gian GPU GTX 1080 | Pareto frontier chất lượng/tốc độ; `pcg3d`, `pcg4d` |
| 2 | Scrambled Linear Pseudorandom Number Generators | D. Blackman, S. Vigna | 2021 | ACM TOMS 47(4) | N/A | S2: 191 · CR: 106 | 10.1145/3460772 | https://prng.di.unimi.it/ · arXiv:1805.01407 | Code C trên trang tác giả | Bảng ns/64 bit + test trên trang tác giả | Họ xoshiro/xoroshiro |
| 3 | Fast splittable pseudorandom number generators | G. L. Steele Jr., D. Lea, C. H. Flood | 2014 | OOPSLA '14 | A | S2 — · CR: 31 | 10.1145/2660193.2660195 | https://doi.org/10.1145/2660193.2660195 | Chưa xác minh được | Chưa xác minh được | SplitMix |
| 4 | TestU01: A C library for empirical testing of random number generators | P. L'Ecuyer, R. Simard | 2007 | ACM TOMS 33(4) | N/A | S2: 1137 · CR: 794 | 10.1145/1268776.1268777 | https://doi.org/10.1145/1268776.1268777 | Chưa xác minh được | — | Bộ test SmallCrush/Crush/BigCrush |
| 5 | Parallel random numbers: as easy as 1, 2, 3 | J. K. Salmon, M. A. Moraes, R. O. Dror, D. E. Shaw | 2011 | SC '11 | A | S2: 370 · CR: 174 | 10.1145/2063384.2063405 | https://doi.org/10.1145/2063384.2063405 | Chưa xác minh được | Chưa xác minh được | Counter-based RNG (Philox, Threefry) |
| 6 | PCG: A Family of Simple Fast Space-Efficient Statistically Good Algorithms for Random Number Generation | M. E. O'Neill | 2014 | Tech report HMC-CS-2014-0905 (không peer-review) | N/A | Chưa xác minh được | N/A | https://www.pcg-random.org/paper.html | Chưa xác minh được | Chưa xác minh được | Họ PCG |
| 7 | An image synthesizer | K. Perlin | 1985 | ACM SIGGRAPH Computer Graphics 19(3) (SIGGRAPH '85) | A* | S2 — · CR: 1346 | 10.1145/325165.325247 | https://doi.org/10.1145/325165.325247 | N/A | N/A | Perlin noise, solid texturing |
| 8 | Improving noise | K. Perlin | 2002 | ACM TOG (SIGGRAPH 2002 — xem §3) | A* | S2 — · CR: 279 | 10.1145/566654.566636 | https://doi.org/10.1145/566654.566636 | Chưa xác minh được | N/A | Quintic fade, bộ gradient cố định |
| 9 | A cellular texture basis function | S. Worley | 1996 | SIGGRAPH '96 | A* | S2: 396 · CR: 203 | 10.1145/237170.237267 | https://doi.org/10.1145/237170.237267 | N/A | Chưa xác minh được | Cellular noise |
| 10 | Efficient Computational Noise in GLSL | I. McEwan, D. Sheets, M. Richardson, S. Gustavson | 2012 | Journal of Graphics Tools 16(2) | N/A | S2: 14 · CR: 7 | 10.1080/2151237X.2012.649621 | https://arxiv.org/abs/1204.1461 | https://github.com/stegu/webgl-noise (MIT) | Không có số trong abstract/README | Simplex/classic noise không texture cho GLSL |
| 11 | Tiling Simplex Noise and Flow Noise in Two and Three Dimensions | S. Gustavson, I. McEwan | 2022 | JCGT 11(1) | N/A | Chưa xác minh được | N/A | https://jcgt.org/published/0011/01/02/ | https://github.com/stegu/psrdnoise (MIT) | Chưa xác minh được | Simplex tiling + analytic derivative + flow |
| 12 | A Survey of Procedural Noise Functions | A. Lagae, S. Lefebvre, R. Cook, T. DeRose, G. Drettakis, D. S. Ebert, J. P. Lewis, K. Perlin, M. Zwicker | 2010 | Computer Graphics Forum 29(8) | Chưa xác minh được | S2: 234 · CR: 180 | 10.1111/j.1467-8659.2010.01827.x | https://doi.org/10.1111/j.1467-8659.2010.01827.x | N/A | So sánh định tính (Table 1; tốc độ ghi "subjective") | Phân loại + so sánh các noise function |
| 13 | Procedural noise using sparse Gabor convolution | A. Lagae, S. Lefebvre, G. Drettakis, P. Dutré | 2009 | ACM TOG (SIGGRAPH 2009 — xem §3) | A* | S2 — · CR: 111 | 10.1145/1531326.1531360 | https://doi.org/10.1145/1531326.1531360 | Chưa xác minh được | Chưa xác minh được | Gabor noise |
| 14 | Wavelet noise | R. L. Cook, T. DeRose | 2005 | ACM TOG (SIGGRAPH 2005 — xem §3) | A* | S2 — · CR: 110 | 10.1145/1073204.1073264 | https://doi.org/10.1145/1073204.1073264 | Chưa xác minh được | Chưa xác minh được | Noise band-limited |
| 15 | The synthesis and rendering of eroded fractal terrains | F. K. Musgrave, C. E. Kolb, R. S. Mace | 1989 | ACM SIGGRAPH Computer Graphics 23(3) (SIGGRAPH '89) | A* | S2: 539 · CR: 179 | 10.1145/74334.74337 | https://doi.org/10.1145/74334.74337 | N/A | N/A | fBm / multifractal terrain |
| 16 | Display of the earth taking into account atmospheric scattering | T. Nishita, T. Sirai, K. Tadamura, E. Nakamae | 1993 | SIGGRAPH '93 | A* | S2: 220 · CR: 93 | 10.1145/166117.166140 | https://doi.org/10.1145/166117.166140 | N/A | N/A | Mô hình scattering Rayleigh/Mie cho hành tinh |
| 17 | Accurate Atmospheric Scattering (GPU Gems 2, ch. 16) | S. O'Neil | 2005 | Sách, Addison-Wesley/NVIDIA | N/A | Chưa xác minh được | N/A | https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-16-accurate-atmospheric-scattering | Chưa xác minh được | ~60 phép tính/vertex; không có FPS cho bản GPU | Scattering trong shader không LUT |
| 18 | Precomputed Atmospheric Scattering | E. Bruneton, F. Neyret | 2008 | Computer Graphics Forum 27(4) | Chưa xác minh được | S2 — · CR: 71 | 10.1111/j.1467-8659.2008.01245.x | https://ebruneton.github.io/precomputed_atmospheric_scattering/ | https://github.com/ebruneton/precomputed_atmospheric_scattering (license chưa xác minh) | Chưa xác minh được | LUT 4D cho multiple scattering |
| 19 | A Scalable and Production Ready Sky and Atmosphere Rendering Technique | S. Hillaire | 2020 | Computer Graphics Forum 39(4) | Chưa xác minh được | S2: 22 · CR: 16 | 10.1111/cgf.14050 | https://doi.org/10.1111/cgf.14050 | Chưa xác minh được | Chưa xác minh được | LUT rẻ, tham số động |
| 20 | An Inexpensive BRDF Model for Physically-based Rendering | C. Schlick | 1994 | Computer Graphics Forum 13(3) | Chưa xác minh được | S2: 674 · CR: 357 | 10.1111/1467-8659.1330233 | https://doi.org/10.1111/1467-8659.1330233 | N/A | Chưa xác minh được | Xấp xỉ Fresnel |
| 21 | On the Spiral Structure of Disk Galaxies | C. C. Lin, F. H. Shu | 1964 | The Astrophysical Journal 140 | N/A | S2: 908 · CR: 986 | 10.1086/147955 | https://doi.org/10.1086/147955 | N/A | N/A | Density wave theory |
| 22 | On the Disks of Spiral and S0 Galaxies | K. C. Freeman | 1970 | The Astrophysical Journal 160 | N/A | S2: 1701 · CR: 1784 | 10.1086/150474 | https://doi.org/10.1086/150474 | N/A | N/A | Exponential disc |
| 23 | A new formula describing the scaffold structure of spiral galaxies | H. I. Ringermacher, L. R. Mead | 2009 | MNRAS 397(1), 164–171 | N/A | S2: 32 · CR: 32 | 10.1111/j.1365-2966.2009.14950.x | https://academic.oup.com/mnras/article/397/1/164/996750 | N/A | So với 21 thiên hà | Công thức spiral có bar |
| 24 | A better way to construct the sunflower head | H. Vogel | 1979 | Mathematical Biosciences 44(3–4) | N/A | S2: 391 · CR: 325 | 10.1016/0025-5564(79)90080-4 | https://doi.org/10.1016/0025-5564(79)90080-4 | N/A | N/A | Golden-angle spiral |
| 25 | Fast Poisson disk sampling in arbitrary dimensions | R. Bridson | 2007 | ACM SIGGRAPH 2007 sketches | A* (sketch) | S2: 747 · CR: 416 | 10.1145/1278780.1278807 | https://doi.org/10.1145/1278780.1278807 | Chưa xác minh được | Chưa xác minh được | Poisson disk O(N) |
| 26 | Graphical Perception: Theory, Experimentation, and Application to the Development of Graphical Methods | W. S. Cleveland, R. McGill | 1984 | JASA 79(387) | N/A | S2: 2052 · CR: 1281 | 10.1080/01621459.1984.10478080 | https://doi.org/10.1080/01621459.1984.10478080 | N/A | Thí nghiệm người dùng (chi tiết chưa đọc) | Thứ hạng elementary perceptual tasks |
| 27 | On the psychophysical law | S. S. Stevens | 1957 | Psychological Review 64(3) | N/A | S2: 3593 · CR: 2647 | 10.1037/h0046162 | https://doi.org/10.1037/h0046162 | N/A | Chưa xác minh được | Power law |
| 28 | The relative effectiveness of some common graduated point symbols in the presentation of quantitative data | J. J. Flannery | 1971 | Canadian Cartographer (Cartographica) 8(2) | N/A | S2: 128 · CR: 79 | 10.3138/J647-1776-745H-3667 | https://doi.org/10.3138/J647-1776-745H-3667 | N/A | Chưa xác minh được | Apparent-magnitude scaling |
| 29 | ColorBrewer.org: An Online Tool for Selecting Colour Schemes for Maps | M. Harrower, C. A. Brewer | 2003 | The Cartographic Journal 40(1) | N/A | S2: 1375 · CR: 920 | 10.1179/000870403235002042 | https://colorbrewer2.org/ (chưa mở) | Chưa xác minh được | N/A | Qualitative/sequential/diverging schemes |
| 30 | Color Universal Design (CUD) — How to make figures and presentations that are friendly to colorblind people | M. Okabe, K. Ito | 2002 (sửa 2008) | Trang web tác giả | N/A | N/A | N/A | https://jfly.uni-koeln.de/color/ | N/A | N/A | Palette 8 màu CVD-safe |
| 31 | Points of view: Color blindness | B. Wong | 2011 | Nature Methods 8(6) | N/A | S2: 311 · CR: 357 | 10.1038/nmeth.1618 | https://doi.org/10.1038/nmeth.1618 | N/A | N/A | Phổ biến palette Okabe–Ito |
| 32 | Crowdsourcing graphical perception: using Mechanical Turk to assess visualization design | J. Heer, M. Bostock | 2010 | CHI '10 | A* | S2: 968 · CR: 589 | 10.1145/1753326.1753357 | https://idl.uw.edu/papers/crowdsourcing-graphical-perception | N/A | Replication trên MTurk (số liệu chưa đọc) | Xác nhận lại graphical perception |
| 33 | Choosing effective colours for data visualization | C. G. Healey | 1996 | IEEE Visualization '96 | A (IEEE VIS) | S2: 356 · CR: 130 | 10.1109/VISUAL.1996.568118 | https://doi.org/10.1109/VISUAL.1996.568118 | N/A | Chưa xác minh được | Chọn màu phân biệt nhanh |
| 34 | Colour displays for categorical images | C. Glasbey, G. van der Heijden, V. F. K. Toh, A. Gray | 2007 | Color Research & Application 32(4) | N/A | S2: 43 · CR: 42 | 10.1002/col.20327 | https://doi.org/10.1002/col.20327 | N/A | Chưa xác minh được | Palette cực đại khoảng cách |
| 35 | Colorgorical: Creating discriminable and preferable color palettes for information visualization | C. C. Gramazio, D. H. Laidlaw, K. B. Schloss | 2017 | IEEE TVCG 23(1) | N/A | S2: 167 · CR: 149 | 10.1109/TVCG.2016.2598918 | https://doi.org/10.1109/TVCG.2016.2598918 | Chưa xác minh được | Chưa xác minh được | Cân bằng discriminability / preference |
| 36 | A perceptual color space for image processing (Oklab) | B. Ottosson | 2020 | Blog (không peer-review); chuẩn hoá trong W3C CSS Color 4 | N/A | N/A | N/A | https://bottosson.github.io/posts/oklab/ · https://www.w3.org/TR/css-color-4/ | N/A | Hue RMS 0.49 vs CIELAB 0.69 (tự công bố) | Oklab / OKLCH |
| 37 | The OpenGL ES Shading Language 3.00 | Khronos Group | 2013–2016 | Specification | N/A | N/A | N/A | https://registry.khronos.org/OpenGL/specs/es/3.0/GLSL_ES_Specification_3.00.pdf | N/A | N/A | `highp uint` 32 bit, wrap; precision của built-in |

Nguồn thực hành (secondary, không dùng làm bằng chứng chính): Inigo Quilez, "Domain warping" (https://iquilezles.org/articles/warp/); `bryc/code` PRNGs.md (https://github.com/bryc/code/blob/master/jshash/PRNGs.md); `github-linguist/linguist` `languages.yml`.
