# 04 — Layout algorithms, navigation & visualization effectiveness

Phạm vi: `packages/galaxy-engine/algorithms`, `packages/galaxy-engine/physics` (và phần camera / Time Machine ở `apps/web/components`).
Ngày research: 2026-12-22. Repo đang trống (greenfield) nên mọi đường dẫn file là **đề xuất**, mọi con số không trích từ nguồn đều ghi **Estimated impact**.

Quy ước trung thực:
- Metadata paper (title, authors, year, venue, citation count) lấy từ **Semantic Scholar Graph API, tra theo DOI, ngày 2026-12-22**.
- "Measured result" chỉ ghi khi tôi đọc được trong chính paper / trang chính thức. Nếu chỉ xác minh được metadata thì ghi "Chưa xác minh được".
- **CORE rank: Chưa xác minh được cho tất cả venue** — portal.core.edu.au trả HTTP 403 cho công cụ fetch. Journal (TVCG, CGF, PLOS ONE, SPE, Nature, IJHCS, CSUR, TAP) không thuộc bảng xếp hạng conference của CORE → N/A.

---

## 1. Problems

| # | Vấn đề | Ràng buộc từ KPI |
|---|--------|------------------|
| P1 | Đặt 1–5.000 planet bán kính khác nhau, không chồng lấn, deterministic | 60 FPS, 1000+ planet, cùng user → cùng galaxy |
| P2 | Layout dependency link và mạng multi-developer (Phase 3); ổn định theo thời gian | Planet không được "nhảy" trong Time Machine |
| P3 | Camera chuyển scale galaxy → planet mượt | Không gây chóng mặt, có đường lui |
| P4 | 3D có thực sự hiệu quả không? | Cần 2D fallback, label, search/filter |
| P5 | Animated transition & temporal replay (Time Machine) | Người xem phải hiểu được xu hướng, không chỉ "đẹp" |

---

## 2. Candidate methods

Thang điểm: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C <70. Chỉ khuyến nghị S/A. Điểm là đánh giá của tôi theo rubric, không phải số đo.

### P1 — Placement không chồng lấn, deterministic

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Vogel spiral / phyllotaxis, index = thứ tự tạo repo (append-only)** | Vogel, "A better way to construct the sunflower head" | Mathematical Biosciences | 1979 | N/A (journal) | 391 | Paper: Chưa xác minh được (chỉ metadata). d3-force docs: vị trí khởi tạo dùng phyllotaxis "so chosen to ensure a deterministic, uniform distribution" | O(n), closed-form | Có (d3-force, d3-force-3d dùng làm init) | 86 | A |
| Circle packing front-chain (group theo language) | Wang et al., "Visualization of large hierarchical data by circle packing" | CHI | 2006 | Chưa xác minh được | 221 | Chưa xác minh được. d3-hierarchy `packSiblings` ghi rõ dùng "front-chain packing algorithm by Wang et al." | ~O(n) mỗi cấp | Có (d3-hierarchy) | 83 | A |
| Poisson-disk sampling (Bridson) | Bridson, "Fast Poisson disk sampling in arbitrary dimensions" | SIGGRAPH (sketch) | 2007 | Chưa xác minh được | 747 | Từ paper: O(N), k = 30 điển hình, bước 2 chạy đúng 2N−1 lần; không có bảng timing | O(N) | Có (thuật toán 1 trang, nhiều bản cài) | 78 | B |
| Force collide / overlap removal hậu xử lý | Dwyer, Marriott, Stuckey, "Fast Node Overlap Removal" | Graph Drawing | 2005 | Chưa xác minh được | 157 | Chưa xác minh được | Lặp, phụ thuộc số iteration | Có (d3-force `forceCollide`) | 72 | B |
| Voronoi treemap | Balzer & Deussen, "Voronoi treemaps" | IEEE InfoVis | 2005 | Chưa xác minh được | 198 | Chưa xác minh được | Lặp Lloyd, nặng | Hạn chế | 57 | C |

Nhận xét so sánh:
- Bridson cho blue-noise đẹp nhưng dùng **một** khoảng cách `r` cố định; planet bán kính khác nhau buộc phải lấy `r = 2·r_max` (lãng phí) hoặc tự mở rộng thuật toán (không còn đúng paper). Hợp cho star field nền / vành đai tiểu hành tinh.
- Circle packing đảm bảo không chồng lấn theo cấu trúc và group theo language sẵn, nhưng thêm 1 repo là pack lại cả nhóm → planet nhảy trong Time Machine.
- Vogel với index = thứ tự `created_at` là **append-only**: vị trí planet thứ n chỉ phụ thuộc các planet trước nó → thêm repo mới không dịch planet cũ. Đây là tính chất quyết định cho Time Machine và determinism.

### P2 — Dependency link, mạng developer, ổn định theo thời gian

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Force-directed (FR-family) + Barnes–Hut, bản `d3-force-3d`, precompute + seed cố định** | Fruchterman & Reingold, "Graph drawing by force-directed placement"; Barnes & Hut, "A hierarchical O(N log N) force-calculation algorithm" | Software: Practice & Experience; Nature | 1991; 1986 | N/A (journal) | 7168; 3869 | Paper gốc: Chưa xác minh được. d3 docs: Barnes–Hut, θ mặc định 0.9, O(n log n) mỗi lần áp lực; random source mặc định là LCG seed cố định; 300 tick mặc định | O(n log n)/tick | Có (d3-force; d3-force-3d: 1D/2D/3D, octree, MIT, 460 stars) | 86 | A |
| **Pin/anchor node cũ (mental-map preservation)** | Misue, Eades, Lai, Sugiyama, "Layout Adjustment and the Mental Map"; Archambault, Purchase, Pinaud (xem P5) | JVLC; IEEE TVCG | 1995; 2011 | N/A (journal) | 682; 299 | Archambault 2011 (abstract, qua kết quả search): giữ mental map "had little influence" lên error rate/response time; bài 2013 cùng nhóm lại báo có lợi cho orientation task → bằng chứng **không thống nhất** | O(1) (set `fx/fy/fz`) | Có (d3-force hỗ trợ `fx`,`fy`) | 82 | A |
| ForceAtlas2 | Jacomy, Venturini, Heymann, Bastian | PLOS ONE | 2014 | N/A (journal) | 2954 | Từ paper: benchmark 68 network (5–23.133 node); thời gian trung bình đạt 90% chất lượng: Yifan Hu 333 ms, FA2 638 ms, FA2-LinLog 1.184 ms, FR 20.201 ms; đạt 50%: FA2 68 ms, Yifan Hu 98 ms, FR 7.853 ms. Paper nói rõ kết quả "is not deterministic" (phụ thuộc trạng thái đầu) | O(n log n) với Barnes–Hut | Có (Gephi; code Java chính thức) | 82 | A |
| Hierarchical edge bundling | Holten, "Hierarchical Edge Bundles" | IEEE TVCG (InfoVis) | 2006 | N/A (journal) | 1171 | Chưa xác minh được | O(E) spline | Có (d3 có ví dụ) | 73 | B |
| Stress majorization | Gansner, Koren, North, "Graph Drawing by Stress Majorization" | Graph Drawing | 2004 | Chưa xác minh được (nguồn thứ cấp ghi GD = A, chưa đối chiếu portal) | 495 | Chưa xác minh được | Cần all-pairs distance, O(n²) bộ nhớ | Hạn chế trong JS | 66 | C |
| sfdp / Yifan Hu multilevel | Hu, "Efficient, high-quality force-directed graph drawing" | Chưa xác minh được | Chưa xác minh được | N/A | Chưa xác minh được | Chỉ có số gián tiếp từ benchmark FA2 ở trên | Multilevel, khó cài | Graphviz (không có bản JS được xác minh) | 65 | C |
| Force-directed edge bundling | Holten & van Wijk | Computer Graphics Forum (EuroVis) | 2009 | N/A (journal) | 681 | Chưa xác minh được | Tương tác cặp cạnh, nặng | Hạn chế | 57 | C |

Tham khảo thêm (metadata đã xác minh, không chấm điểm): Brandes & Mader, "A Quantitative Comparison of Stress-Minimization Approaches for Offline Dynamic Graph Drawing", GD 2011, 71 citations; Beck, Burch, Diehl, Weiskopf, "A Taxonomy and Survey of Dynamic Graph Visualization", CGF 2017, 377 citations.

Nhận xét: trong galaxy của **một** user, vị trí planet đã do P1 quyết định; dependency chỉ nên là đường vẽ, **không** kéo planet. Force layout chỉ cần cho Phase 3 (mạng developer).

### P3 — Camera navigation giữa các scale

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Optimal zoom–pan path (van Wijk & Nuij)** | "Smooth and efficient zooming and panning" | IEEE InfoVis | 2003 | Chưa xác minh được | 130 | Từ paper §6: 26 người dùng tự chỉnh; ρ trung bình 1,42 (SD 0,47), V trung bình 0,90 (SD 0,43); ρ và V không tương quan; biến thiên lớn nên "has to be customizable". Đây là thí nghiệm chọn tham số, **không** phải so sánh với baseline | Closed-form (cosh/sinh/tanh) | Có (`d3.interpolateZoom`, ρ mặc định √2, có `duration` khuyến nghị) | 87 | A |
| Overview+detail (minimap) | Cockburn, Karlson, Bederson, "A review of overview+detail, zooming, and focus+context interfaces" | ACM Computing Surveys | 2008 (S2 ghi 2009) | N/A (journal) | 819 | Chưa xác minh được (chỉ metadata) | UI phụ | Có (pattern phổ biến) | 78 | B |
| Linear lerp + easing (baseline) | Không có paper | — | — | — | — | — | Thấp nhất | Có | 63 | C |
| Speed-dependent automatic zooming | Igarashi & Hinckley | ACM UIST | 2000 | Chưa xác minh được | 216 | Chưa xác minh được | Trung bình | Hạn chế | 61 | C |

### P4 — 3D có hiệu quả không?

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **"2.5D": dữ liệu nằm trên đĩa mỏng, 3D chỉ để trình bày; có 2D map fallback + search/filter + label LOD** | Tổng hợp từ 4 paper dưới | — | — | — | — | Xem từng dòng | Thấp (layout vốn 2D) | Có | 84 | A |
| Pure 2D | Cockburn & McKenzie, "Evaluating the effectiveness of spatial memory in 2D and 3D physical and virtual environments" | CHI | 2002 | Chưa xác minh được | 318 | Abstract (qua kết quả search): hiệu năng **giảm** khi thêm chiều thứ ba, ở cả mô hình vật lý lẫn ảo; người dùng thấy giao diện nhiều chiều hơn "cluttered" hơn. Không lấy được số cụ thể | Thấp | Có | 79 | B |
| City/galaxy metaphor 3D | Wettel, Lanza, Robbes, "Software systems as cities: a controlled experiment" | ICSE | 2011 | Chưa xác minh được | 251 | Abstract ICSE: 41 người tham gia, 4 địa điểm / 3 nước, tăng correctness và giảm completion time "statistically significant". Trang dự án của tác giả: +24% correctness, −12% thời gian so với Eclipse + bảng metric (**chưa đối chiếu được với bảng kết quả trong paper**) | Cao | CodeCity (tool nghiên cứu) | 77 | B |
| Layout graph 3D thể tích đầy đủ | Ware & Mitchell, "Visualizing graphs in three dimensions" | ACM Trans. Applied Perception | 2008 | N/A (journal) | 203 | Abstract (qua UNH repository, kết quả search): người có kỹ năng trace path trong graph tới 1.000 node với error < 10% **khi có stereo độ phân giải cao + motion cue**. Màn hình thường không có stereo | Cao | Có (3d-force-graph) | 63 | C |

Tham khảo thêm: Tavanti & Lind, "2D vs 3D, implications on spatial memory", IEEE InfoVis 2001, 180 citations — kết quả: Chưa xác minh được. Wettel & Lanza, "Visualizing Software Systems as Cities", VISSOFT 2007, 330 citations. "Software Galaxies" (anvaka/pm, GitHub, MIT, 1,8k stars; layout tính offline bằng ngraph.offline.layout / ngraph.native) là tiền lệ production, **không phải paper** và không có đánh giá người dùng.

Kết luận từ bằng chứng: lợi ích đo được của CodeCity đến từ metaphor + mapping metric rõ ràng trên task cụ thể, không chứng minh "3D tốt hơn 2D" nói chung; hai nghiên cứu spatial memory cho kết quả trái chiều/bất lợi cho 3D; lợi ích 3D cho graph cần stereo + chuyển động. Vì vậy: giữ 3D cho trải nghiệm, nhưng mọi thông tin phải đọc được ở góc nhìn top-down.

### P5 — Animated transition & Time Machine

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Slider do người dùng điều khiển + vị trí ổn định (append-only) + staged enter transition** | Heer & Robertson, "Animated Transitions in Statistical Data Graphics"; Tversky, Morrison, Bétrancourt, "Animation: can it facilitate?" | IEEE TVCG (InfoVis); IJHCS | 2007; 2002 | N/A (journal) | 582; 1949 | Heer & Robertson (abstract): 2 controlled experiment, animated transition "can significantly improve graphical perception". Tversky et al. (qua kết quả search): animation thường thất bại vì quá nhanh/phức tạp (Apprehension Principle); interactivity có thể khắc phục | Thấp–trung bình | Có (GSAP timeline) | 86 | A |
| **Static trace / small multiples bổ sung cho phân tích và Comparison** | Robertson, Fernandez, Fisher, Lee, Stasko, "Effectiveness of Animation in Trend Visualization" | IEEE TVCG (InfoVis) | 2008 | N/A (journal) | 436 | Từ abstract (trang Microsoft Research): animation "is the fastest technique for presentation" nhưng "does lead to many participant errors"; "Animation is the least effective form for analysis"; hai dạng static "significantly faster than animation"; small multiples "more accurate" | Thấp | Có | 80 | A |
| Animation vs small multiples cho dynamic graph | Archambault, Purchase, Pinaud | IEEE TVCG | 2011 | N/A (journal) | 299 | Abstract (qua kết quả search): small multiples nhanh hơn animation ở cả 5 task; nhưng nhiều lỗi hơn ở task xác định node/edge được thêm cùng timeslice | — | — | (bằng chứng) | — |
| Chỉ autoplay animation | — | — | — | — | — | Bị Robertson et al. phản bác cho mục đích phân tích | Thấp nhất | Có | 75 | B |

---

## 3. Verification log

| Hạng mục | Cách xác minh | Trạng thái |
|---|---|---|
| Title/authors/year/venue/citations của 27 paper | Semantic Scholar Graph API `paper/batch` theo DOI, 2026-12-22 | Đã xác minh (27/28 DOI trả kết quả) |
| DOI `10.1109/TVCG.2008.59` (Elmqvist & Tsigas, occlusion taxonomy — theo trí nhớ) | API trả null | Chưa xác minh được → **không dùng** làm bằng chứng |
| Hu, "Efficient, high-quality force-directed graph drawing" | Không tra | Chưa xác minh được (venue, năm, citations) |
| Bridson — nội dung | Đọc PDF gốc (cs.ubc.ca) | Đã xác minh: O(N), k=30, 3 bước |
| van Wijk & Nuij — nội dung | Đọc PDF gốc (vanwijk.win.tue.nl) trang 1–8 | Đã xác minh: công thức (9), n=26, ρ=1,42±0,47, V=0,90±0,43 |
| ForceAtlas2 — benchmark, non-determinism, code | Trang PLOS ONE | Đã xác minh |
| Robertson et al. — abstract | Trang Microsoft Research | Đã xác minh |
| Heer & Robertson — abstract | idl.uw.edu | Đã xác minh mức abstract; chi tiết staging/thời lượng: Chưa xác minh được |
| Wettel et al. — abstract | Trang ICSE 2011 | Đã xác minh; con số 24%/12% chỉ từ trang tác giả (wettel.github.io, qua search); PDF paper trả 404/403 |
| Cockburn & McKenzie, Ware & Mitchell, Archambault et al., Tversky et al. — kết quả | Chỉ qua snippet/abstract trong kết quả search; PDF/landing page bị chặn hoặc không đọc được | Mức abstract, **chưa đọc bản đầy đủ** |
| FR 1991, Barnes–Hut 1986, Vogel 1979, Wang 2006, Balzer 2005, Dwyer 2005, Gansner 2004, Holten 2006/2009, Misue 1995, Igarashi 2000, Tavanti 2001, Cockburn review, Beck 2017, Brandes 2011 — kết quả đo | Không fetch nội dung | Chỉ metadata; Measured result: Chưa xác minh được |
| d3-force, d3-force-3d, d3-interpolate, d3-hierarchy | Docs chính thức d3js.org và README GitHub | Đã xác minh các câu trích ở trên |
| CORE rank mọi conference | portal.core.edu.au → HTTP 403 | Chưa xác minh được |
| Bằng chứng về motion sickness trên màn hình phẳng | Không tìm/đọc paper nào | Chưa xác minh được — khuyến nghị reduced-motion bên dưới là thực hành kỹ thuật, không phải kết quả nghiên cứu đã kiểm chứng |
| Citation count | Chỉ Semantic Scholar; không đối chiếu Google Scholar | — |

---

## 4. Recommended methods & repo mapping

### R1 (A, 86) — Append-only Vogel spiral cho planet

- **Problem:** P1 + ổn định Time Machine + determinism.
- **Evidence:** Vogel 1979 (mô hình phyllotaxis); d3-force chọn phyllotaxis làm vị trí khởi tạo vì "deterministic, uniform distribution" (docs chính thức).
- **File/function:** `packages/galaxy-engine/algorithms/layout.ts: layoutGalaxy(repos: Repo[], seed: string): PlanetPosition[]`; PRNG ở `packages/galaxy-engine/algorithms/prng.ts: seededRandom(seed)`.
- **Steps:**
  1. Sort repo theo `(created_at, id)` — thứ tự toàn phần, ổn định.
  2. Với planet thứ n có bán kính `ρ_n` (từ stars, clamp): `A_n = A_{n-1} + (k·ρ_n)²`, `r_n = sqrt(A_n)`, `θ_n = n · 2.39996323` (golden angle, rad) `+ θ_0(seed)`. Vị trí chỉ phụ thuộc planet 0..n.
  3. `y_n` = jitter nhỏ từ hash `(seed, repo.id)` để có độ dày đĩa; không dùng `Math.random()`.
  4. Kiểm tra chồng lấn bằng spatial hash grid; nếu planet n chạm planet cũ thì **chỉ đẩy planet n** ra ngoài theo bán kính (giữ append-only).
  5. Seed = hash của GitHub user id (không phải login, vì login đổi được).
- **Expected benefit:** O(n) + grid; layout 5.000 planet < 10 ms trên laptop — **Estimated impact**. Độ dịch chuyển planet cũ khi thêm repo = 0 theo cấu trúc.
- **Risks/trade-offs:** Công thức cộng dồn diện tích không được chứng minh là không chồng lấn với bán kính chênh lớn → bắt buộc bước 4 và test. Hình dạng là đĩa hướng dương, không tự có "nhánh xoắn" — nhánh xoắn chỉ là trang trí shader/particle. Repo bị xoá sẽ để lại lỗ (chấp nhận, hoặc coi như planet chết).
- **Phase 2 tuỳ chọn (A, 83):** chế độ "cluster theo language" dùng `d3-hierarchy` `pack()` — chỉ cho view tĩnh, không dùng trong Time Machine vì pack lại làm planet nhảy.
- **Bridson (B, 78):** chỉ dùng cho star field / asteroid trang trí ở `packages/galaxy-engine/generators`, không dùng cho planet.

### R2 (A, 87) — Camera fly-to theo van Wijk & Nuij

- **Problem:** P3.
- **Evidence:** paper InfoVis 2003 (đường tối ưu closed-form; thí nghiệm 26 người cho ρ≈1,42, V≈0,90); `d3.interpolateZoom` cài đúng paper, ρ mặc định √2, có sẵn `duration` khuyến nghị.
- **File/function:** `packages/galaxy-engine/physics/cameraPath.ts: flyToPath(from: View, to: View): { at(t): View; duration: number }` với `View = [cx, cz, w]`; dùng ở `apps/web/components/CameraRig.tsx`.
- **Steps:**
  1. Biểu diễn view bằng điểm nhìn trên mặt phẳng galaxy `(cx, cz)` và bề rộng nhìn thấy `w = 2·d·tan(fov/2)`.
  2. `const i = d3.interpolateZoom(from, to)`; GSAP tween `t: 0→1` trong `i.duration × speedFactor`; mỗi frame đặt target và khoảng cách camera từ `i(t)`. Giữ nguyên góc nghiêng/azimuth hoặc lerp riêng.
  3. Người dùng kéo/scroll giữa chừng → huỷ tween ngay.
  4. `prefers-reduced-motion` → thay fly bằng cross-fade; cho chỉnh `speedFactor` (paper nói tham số phải tuỳ biến được).
  5. Luôn có nút "Back to galaxy" và phím Esc.
- **Expected benefit:** chuyển cảnh xa không bị "trượt dài ở mức zoom sâu" như lerp tuyến tính (lập luận của paper §1); cảm nhận mượt hơn — **Estimated impact**, paper không so sánh định lượng với baseline.
- **Risks:** mô hình là 2D map; thành phần xoay 3D nằm ngoài paper. Phụ thuộc thêm `d3-interpolate` (nhỏ); nếu không muốn thêm dependency thì công thức (9) của paper khoảng 20 dòng.

### R3 (A, 86 / 82) — Phase 3: `d3-force-3d` precompute + pin node cũ; trong galaxy đơn thì link không kéo planet

- **Problem:** P2.
- **Evidence:** FR 1991 và Barnes–Hut 1986 (nền tảng); d3 docs: Barnes–Hut θ=0,9, O(n log n), random source LCG seed cố định, init phyllotaxis; benchmark FA2 cho thấy FR thuần chậm hơn nhiều (20.201 ms so với 638 ms trung bình) nên **bắt buộc** dùng bản có Barnes–Hut. Misue 1995 / Archambault 2011 về mental map.
- **File/function:** `packages/galaxy-engine/physics/networkLayout.ts: layoutNetwork(nodes, links, prev?: Map<id, Vec3>): Map<id, Vec3>`; `packages/galaxy-engine/algorithms/links.ts: visibleLinks(selection, links)`.
- **Steps:**
  1. Galaxy đơn: vẽ dependency bằng đường cong, chỉ hiện link của planet đang hover/chọn (details on demand). Không bundling ở MVP.
  2. Phase 3: chạy simulation trong Web Worker, `simulation.stop()` rồi `tick(300)` cố định; node theo thứ tự id đã sort; không dùng timer nội bộ.
  3. Khi mạng lớn dần: gán `fx/fy/fz` cho node đã có trong `prev`, chỉ node mới được tự do; node mới khởi tạo ở trọng tâm các hàng xóm.
  4. Cache kết quả theo `(snapshot hash)`.
- **Expected benefit:** layout vài nghìn node trong vài trăm ms — **Estimated impact**; node cũ dịch chuyển = 0 khi pin.
- **Risks:** pin toàn bộ làm chất lượng layout giảm dần theo thời gian (cần "re-layout" thủ công có animation); bằng chứng về lợi ích mental map không thống nhất; floating-point khác engine có thể lệch bit cuối → golden test so sánh với epsilon hoặc lưu toạ độ đã tính. ForceAtlas2 (A, 82) là phương án dự phòng nếu chất lượng cluster kém, nhưng paper tự nhận không deterministic và bản JS là 2D.

### R4 (A, 84) — 2.5D + 2D fallback + search/filter

- **Problem:** P4.
- **Evidence:** Cockburn & McKenzie 2002 (3D làm giảm hiệu năng spatial memory); Ware & Mitchell 2008 (lợi ích 3D cần stereo + motion); Wettel et al. 2011 (metaphor có lợi trên task cụ thể).
- **File/function:** R1 đã cho toạ độ 2D; `apps/web/components/GalaxyMap2D.tsx` (dùng lại `layoutGalaxy`), `apps/web/components/SearchBar.tsx`, `apps/web/components/PlanetLabels.tsx`.
- **Steps:** camera mặc định nghiêng nhìn từ trên; label billboard chỉ cho top-N theo stars + planet đang hover (LOD); search → gọi `flyToPath`; filter language làm mờ planet khác; nút chuyển 2D map (cũng là fallback khi không có WebGL và là danh sách truy cập được bằng bàn phím).
- **Expected benefit:** giảm occlusion và mất phương hướng — **Estimated impact**.
- **Risks:** ít "wow" hơn layout thể tích; cần giữ hai view đồng bộ (cùng nguồn toạ độ nên chi phí thấp).

### R5 (A, 86 / 80) — Time Machine: scrub + vị trí ổn định + staged; Comparison: side-by-side

- **Problem:** P5.
- **Evidence:** Robertson et al. 2008 (animation nhanh để trình bày nhưng nhiều lỗi, kém nhất cho phân tích); Heer & Robertson 2007 (animated transition cải thiện graphical perception); Tversky et al. 2002 (cần tốc độ vừa phải + interactivity); Archambault et al. 2011.
- **File/function:** `packages/galaxy-engine/algorithms/timeline.ts: snapshotAt(repos, t): PlanetState[]` (hàm thuần: lọc `created_at ≤ t`, nội suy stars); `apps/web/components/TimeMachine.tsx`.
- **Steps:**
  1. Layout tính **một lần** cho toàn bộ lịch sử (R1); `snapshotAt` chỉ quyết định hiện/ẩn và kích thước → planet không bao giờ đổi chỗ.
  2. Slider kéo được, có play/pause, tốc độ chỉnh được; không chỉ autoplay.
  3. Staged: planet mới scale-in + glow trước, sau đó mới tăng kích thước planet cũ.
  4. Kèm biểu đồ tĩnh (số repo / stars theo thời gian) làm thanh slider — bản "trace" cho phân tích.
  5. Galaxy Comparison = hai canvas cạnh nhau, cùng scale, cùng slider thời gian (small multiples).
- **Expected benefit:** người xem theo dõi được planet qua thời gian (object constancy), ít lỗi đọc xu hướng hơn autoplay — **Estimated impact** suy ra từ các paper, chưa đo trên GitGalaxy.
- **Risks:** nội suy stars theo thời gian cần dữ liệu lịch sử (API GitHub không cho sẵn stars-over-time rẻ) → MVP chỉ dùng `created_at`/`pushed_at`.

---

## 5. Benchmark / test plan

Đặt ở `packages/galaxy-engine/algorithms/__tests__/` (Vitest), dữ liệu sinh bằng PRNG có seed.

| Test | Cách đo | Ngưỡng đề xuất (Estimated, cần hiệu chỉnh) |
|---|---|---|
| Layout time | `layoutGalaxy` với n = 100 / 1.000 / 5.000, bán kính phân bố lệch (power-law), median 20 lần | < 1 ms / < 5 ms / < 20 ms |
| Overlap count | Duyệt cặp qua spatial hash: `dist < r_i + r_j + margin` | = 0 ở mọi n và mọi seed thử (property test 100 seed) |
| Determinism | Golden file: `layoutGalaxy(fixture, seed)` so với JSON đã commit; chạy lại 2 lần trong 1 process và trên CI (Node khác version) | Bằng nhau trong epsilon 1e-9 |
| Không phụ thuộc thứ tự input | Shuffle `repos` trước khi gọi | Kết quả giống hệt |
| Layout stability (Time Machine) | Với t₁ < t₂: `mean‖p_i(t₂) − p_i(t₁)‖ / đường kính galaxy` trên các planet tồn tại ở cả hai | = 0 cho R1; < 0,01 cho network có pin |
| Network layout (Phase 3) | 500 / 2.000 / 10.000 node, 300 tick trong Worker | Ghi nhận baseline; không block main thread |
| Camera path | `flyToPath(a,b).at(0) = a`, `.at(1) = b`; `w(t)` liên tục; so sánh với `d3.interpolateZoom` nếu tự cài | Sai số < 1e-6 |
| FPS | Scene 1.000 và 5.000 planet (instanced), đo frame time khi fly-to | P95 frame time < 16,7 ms ở 1.000 planet |
| So sánh variant | Baseline: random + forceCollide; A: Vogel append-only; B: d3 pack theo language; C: Bridson r=2·r_max | Bảng: time, overlap, stability, bán kính galaxy (độ chặt) |
| Usability (thủ công, 5 người) | Task "tìm repo X", "repo nào nhiều sao nhất năm Y" ở 3D vs 2D map, scrub vs autoplay | Ghi thời gian + lỗi; không có ngưỡng |

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. CORE: Chưa xác minh được cho mọi conference (portal 403); N/A cho journal. URL là DOI resolver trừ khi ghi khác. "Official GitHub: N/A" nghĩa là tôi không tìm/không xác minh được repo chính thức.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Fast Poisson disk sampling in arbitrary dimensions | R. Bridson | 2007 | SIGGRAPH (sketches) | Chưa xác minh được | 747 | 10.1145/1278780.1278807 | https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph07-poissondisk.pdf | N/A (paper nhắc "accompanying prototype code", chưa xác minh link) | Không có bảng timing; phân tích O(N) | Poisson-disk O(N) mọi số chiều, k=30 |
| 2 | A better way to construct the sunflower head | H. Vogel | 1979 | Mathematical Biosciences | N/A | 391 | 10.1016/0025-5564(79)90080-4 | https://doi.org/10.1016/0025-5564(79)90080-4 | N/A | Chưa xác minh được | Mô hình phyllotaxis r∝√n, góc vàng |
| 3 | Visualization of large hierarchical data by circle packing | W. Wang, H. Wang, G. Dai, H. Wang | 2006 | CHI | Chưa xác minh được | 221 | 10.1145/1124772.1124851 | https://doi.org/10.1145/1124772.1124851 | N/A (cài trong d3-hierarchy) | Chưa xác minh được | Front-chain circle packing |
| 4 | Voronoi treemaps | M. Balzer, O. Deussen | 2005 | IEEE InfoVis | Chưa xác minh được | 198 | 10.1109/INFVIS.2005.1532128 | https://doi.org/10.1109/INFVIS.2005.1532128 | N/A | Chưa xác minh được | Treemap ô đa giác |
| 5 | Fast Node Overlap Removal | T. Dwyer, K. Marriott, P. J. Stuckey | 2005 | Graph Drawing | Chưa xác minh được | 157 | 10.1007/11618058_15 | https://doi.org/10.1007/11618058_15 | N/A | Chưa xác minh được | Khử chồng lấn bằng ràng buộc |
| 6 | Graph drawing by force-directed placement | T. M. J. Fruchterman, E. Reingold | 1991 | Software: Practice & Experience | N/A | 7168 | 10.1002/spe.4380211102 | https://doi.org/10.1002/spe.4380211102 | N/A | Chưa xác minh được | Force-directed layout kinh điển |
| 7 | A hierarchical O(N log N) force-calculation algorithm | J. Barnes, P. Hut | 1986 | Nature | N/A | 3869 | 10.1038/324446a0 | https://doi.org/10.1038/324446a0 | N/A | Chưa xác minh được | Xấp xỉ lực bằng cây |
| 8 | ForceAtlas2, a Continuous Graph Layout Algorithm for Handy Network Visualization Designed for the Gephi Software | M. Jacomy, T. Venturini, S. Heymann, M. Bastian | 2014 | PLOS ONE | N/A | 2954 | 10.1371/journal.pone.0098679 | https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0098679 | https://github.com/gephi/gephi (LayoutPlugin/forceAtlas2); benchmark: https://github.com/medialab/benchmarkForceAtlas2 | 68 network, 5–23.133 node; QO time: YH 333 ms, FA2 638 ms, FR 20.201 ms | Layout liên tục, tích hợp Barnes–Hut, LinLog |
| 9 | Graph Drawing by Stress Majorization | E. Gansner, Y. Koren, S. North | 2004 | Graph Drawing | Chưa xác minh được | 495 | 10.1007/978-3-540-31843-9_25 | https://doi.org/10.1007/978-3-540-31843-9_25 | N/A | Chưa xác minh được | Stress majorization cho graph drawing |
| 10 | Force-Directed Edge Bundling for Graph Visualization | D. Holten, J. J. van Wijk | 2009 | Computer Graphics Forum | N/A | 681 | 10.1111/j.1467-8659.2009.01450.x | https://doi.org/10.1111/j.1467-8659.2009.01450.x | N/A | Chưa xác minh được | Bundling không cần hierarchy |
| 11 | Hierarchical Edge Bundles: Visualization of Adjacency Relations in Hierarchical Data | D. Holten | 2006 | IEEE TVCG | N/A | 1171 | 10.1109/TVCG.2006.147 | https://doi.org/10.1109/TVCG.2006.147 | N/A | Chưa xác minh được | Bundling theo hierarchy |
| 12 | Layout Adjustment and the Mental Map | K. Misue, P. Eades, W. Lai, K. Sugiyama | 1995 | J. Visual Languages and Computing | N/A | 682 | 10.1006/jvlc.1995.1010 | https://doi.org/10.1006/jvlc.1995.1010 | N/A | Chưa xác minh được | Khái niệm mental map |
| 13 | Animation, Small Multiples, and the Effect of Mental Map Preservation in Dynamic Graphs | D. Archambault, H. Purchase, B. Pinaud | 2011 | IEEE TVCG | N/A | 299 | 10.1109/TVCG.2010.78 | https://doi.org/10.1109/TVCG.2010.78 | N/A | User study (số liệu chi tiết: Chưa xác minh được) | Small multiples nhanh hơn; mental map ít ảnh hưởng |
| 14 | A Quantitative Comparison of Stress-Minimization Approaches for Offline Dynamic Graph Drawing | U. Brandes, M. Mader | 2011 | Graph Drawing | Chưa xác minh được | 71 | 10.1007/978-3-642-25878-7_11 | https://doi.org/10.1007/978-3-642-25878-7_11 | N/A | Chưa xác minh được | So sánh chiến lược ổn định dynamic layout |
| 15 | A Taxonomy and Survey of Dynamic Graph Visualization | F. Beck, M. Burch, S. Diehl, D. Weiskopf | 2017 | Computer Graphics Forum | N/A | 377 | 10.1111/cgf.12791 | https://doi.org/10.1111/cgf.12791 | N/A | Survey | Phân loại dynamic graph vis |
| 16 | Smooth and efficient zooming and panning | J. J. van Wijk, W. A. A. Nuij | 2003 | IEEE InfoVis | Chưa xác minh được | 130 | 10.1109/INFVIS.2003.1249004 | https://vanwijk.win.tue.nl/zoompan.pdf | N/A (cài trong d3-interpolate) | 26 người: ρ=1,42±0,47; V=0,90±0,43 | Đường zoom–pan tối ưu closed-form |
| 17 | A review of overview+detail, zooming, and focus+context interfaces | A. Cockburn, A. K. Karlson, B. Bederson | 2008 (S2: 2009) | ACM Computing Surveys | N/A | 819 | 10.1145/1456650.1456652 | https://doi.org/10.1145/1456650.1456652 | N/A | Review | Tổng hợp bằng chứng các kiểu giao diện đa scale |
| 18 | Speed-dependent automatic zooming for browsing large documents | T. Igarashi, K. Hinckley | 2000 | ACM UIST | Chưa xác minh được | 216 | 10.1145/354401.354435 | https://doi.org/10.1145/354401.354435 | N/A | Chưa xác minh được | Zoom tự động theo tốc độ cuộn |
| 19 | Software systems as cities: a controlled experiment | R. Wettel, M. Lanza, R. Robbes | 2011 | ICSE | Chưa xác minh được | 251 | 10.1145/1985793.1985868 | https://2011.icse-conferences.org/content/software-systems-cities-controlled-experiment.html | N/A | 41 người; +24% correctness, −12% time (trang tác giả, chưa đối chiếu paper) | Controlled experiment cho city metaphor 3D |
| 20 | Visualizing Software Systems as Cities | R. Wettel, M. Lanza | 2007 | VISSOFT | Chưa xác minh được | 330 | 10.1109/VISSOF.2007.4290706 | https://doi.org/10.1109/VISSOF.2007.4290706 | N/A | N/A | Đề xuất CodeCity |
| 21 | Evaluating the effectiveness of spatial memory in 2D and 3D physical and virtual environments | A. Cockburn, B. McKenzie | 2002 | CHI | Chưa xác minh được | 318 | 10.1145/503376.503413 | https://doi.org/10.1145/503376.503413 | N/A | User study (số liệu: Chưa xác minh được) | Thêm chiều thứ ba làm giảm hiệu năng |
| 22 | 2D vs 3D, implications on spatial memory | M. Tavanti, M. Lind | 2001 | IEEE InfoVis | Chưa xác minh được | 180 | 10.1109/INFVIS.2001.963291 | https://doi.org/10.1109/INFVIS.2001.963291 | N/A | Chưa xác minh được | Chưa xác minh được |
| 23 | Visualizing graphs in three dimensions | C. Ware, P. Mitchell | 2008 | ACM Trans. Applied Perception | N/A | 203 | 10.1145/1279640.1279642 | https://scholars.unh.edu/ccom/467 | N/A | ≤1.000 node, error <10% với stereo hi-res + motion (abstract) | Lợi ích 3D cho graph phụ thuộc depth cue |
| 24 | Animated Transitions in Statistical Data Graphics | J. Heer, G. Robertson | 2007 | IEEE TVCG (Proc. InfoVis) | N/A | 582 | 10.1109/TVCG.2007.70539 | https://idl.uw.edu/papers/animated-transitions | N/A | 2 controlled experiment (số liệu: Chưa xác minh được) | Animated/staged transition cải thiện graphical perception |
| 25 | Effectiveness of Animation in Trend Visualization | G. Robertson, R. Fernandez, D. Fisher, B. Lee, J. Stasko | 2008 | IEEE TVCG | N/A | 436 | 10.1109/TVCG.2008.125 | https://www.microsoft.com/en-us/research/publication/effectiveness-of-animation-in-trend-visualization/ | N/A | User study (định tính trong abstract) | Animation kém nhất cho phân tích; static nhanh hơn |
| 26 | Animation: can it facilitate? | B. Tversky, J. Morrison, M. Bétrancourt | 2002 | Int. J. Human-Computer Studies | N/A | 1949 | 10.1006/ijhc.2002.1017 | https://doi.org/10.1006/ijhc.2002.1017 | N/A | Review | Congruence & Apprehension Principle |
| 27 | D³ Data-Driven Documents | M. Bostock, V. Ogievetsky, J. Heer | 2011 | IEEE TVCG | N/A | 3623 | 10.1109/TVCG.2011.185 | https://doi.org/10.1109/TVCG.2011.185 | https://github.com/d3/d3 (chưa fetch trang repo) | N/A | Nền tảng của d3-force / d3-hierarchy / d3-interpolate |

Nguồn production (không phải paper): d3-force (https://d3js.org/d3-force/simulation, https://d3js.org/d3-force/many-body), d3-interpolate zoom (https://d3js.org/d3-interpolate/zoom), d3-hierarchy pack (https://d3js.org/d3-hierarchy/pack), d3-force-3d (https://github.com/vasturiano/d3-force-3d), Software Galaxies (https://github.com/anvaka/pm).
