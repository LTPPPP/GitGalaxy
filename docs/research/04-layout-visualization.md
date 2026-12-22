# 04 — Layout algorithms, navigation & visualization effectiveness

Scope: `packages/galaxy-engine/algorithms`, `packages/galaxy-engine/physics` (and the camera / Time Machine parts in `apps/web/components`).
Research date: 2026-12-22. The repo is empty (greenfield), so every file path is a **proposal**, and every number not quoted from a source is marked **Estimated impact**.

Honesty conventions:
- Paper metadata (title, authors, year, venue, citation count) was taken from the **Semantic Scholar Graph API, looked up by DOI, on 2026-12-22**.
- "Measured result" is only filled in when I could read it in the paper itself / the official page. If only the metadata could be verified, it says "Not verified".
- **CORE rank: Not verified for all venues** — portal.core.edu.au returned HTTP 403 to the fetch tool. Journals (TVCG, CGF, PLOS ONE, SPE, Nature, IJHCS, CSUR, TAP) are not part of CORE's conference ranking → N/A.

---

## 1. Problems

| # | Problem | Constraints from the KPIs |
|---|--------|------------------|
| P1 | Place 1–5,000 planets of different radii, non-overlapping, deterministic | 60 FPS, 1000+ planets, same user → same galaxy |
| P2 | Layout of dependency links and the multi-developer network (Phase 3); stable over time | Planets must not "jump" in the Time Machine |
| P3 | Smooth camera transition from galaxy → planet scale | No dizziness, with a way back |
| P4 | Is 3D actually effective? | Needs a 2D fallback, labels, search/filter |
| P5 | Animated transition & temporal replay (Time Machine) | Viewers must be able to understand the trends, not just see something "pretty" |

---

## 2. Candidate methods

Scoring scale: Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C <70. Only S/A are recommended. Scores are my assessment against the rubric, not measurements.

### P1 — Non-overlapping, deterministic placement

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Vogel spiral / phyllotaxis, index = repo creation order (append-only)** | Vogel, "A better way to construct the sunflower head" | Mathematical Biosciences | 1979 | N/A (journal) | 391 | Paper: Not verified (metadata only). d3-force docs: the initial positions use phyllotaxis, "so chosen to ensure a deterministic, uniform distribution" | O(n), closed-form | Yes (d3-force, d3-force-3d use it as init) | 86 | A |
| Front-chain circle packing (grouped by language) | Wang et al., "Visualization of large hierarchical data by circle packing" | CHI | 2006 | Not verified | 221 | Not verified. d3-hierarchy `packSiblings` states that it uses the "front-chain packing algorithm by Wang et al." | ~O(n) per level | Yes (d3-hierarchy) | 83 | A |
| Poisson-disk sampling (Bridson) | Bridson, "Fast Poisson disk sampling in arbitrary dimensions" | SIGGRAPH (sketch) | 2007 | Not verified | 747 | From the paper: O(N), k = 30 typical, step 2 runs exactly 2N−1 times; no timing table | O(N) | Yes (one-page algorithm, many implementations) | 78 | B |
| Force collide / overlap removal as post-processing | Dwyer, Marriott, Stuckey, "Fast Node Overlap Removal" | Graph Drawing | 2005 | Not verified | 157 | Not verified | Iterative, depends on the number of iterations | Yes (d3-force `forceCollide`) | 72 | B |
| Voronoi treemap | Balzer & Deussen, "Voronoi treemaps" | IEEE InfoVis | 2005 | Not verified | 198 | Not verified | Lloyd iterations, heavy | Limited | 57 | C |

Comparative remarks:
- Bridson gives nice blue noise but uses **one** fixed distance `r`; planets of different radii force either `r = 2·r_max` (wasteful) or extending the algorithm yourself (no longer faithful to the paper). Suitable for the background star field / asteroid belt.
- Circle packing guarantees no overlap by construction and groups by language out of the box, but adding 1 repo repacks the whole group → planets jump in the Time Machine.
- Vogel with index = `created_at` order is **append-only**: the position of the nth planet depends only on the planets before it → adding a new repo does not move the existing planets. This is the decisive property for the Time Machine and for determinism.

### P2 — Dependency links, developer network, stability over time

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Force-directed (FR-family) + Barnes–Hut, the `d3-force-3d` implementation, precomputed + fixed seed** | Fruchterman & Reingold, "Graph drawing by force-directed placement"; Barnes & Hut, "A hierarchical O(N log N) force-calculation algorithm" | Software: Practice & Experience; Nature | 1991; 1986 | N/A (journal) | 7168; 3869 | Original papers: Not verified. d3 docs: Barnes–Hut, default θ 0.9, O(n log n) per force application; the default random source is an LCG with a fixed seed; 300 ticks by default | O(n log n)/tick | Yes (d3-force; d3-force-3d: 1D/2D/3D, octree, MIT, 460 stars) | 86 | A |
| **Pin/anchor existing nodes (mental-map preservation)** | Misue, Eades, Lai, Sugiyama, "Layout Adjustment and the Mental Map"; Archambault, Purchase, Pinaud (see P5) | JVLC; IEEE TVCG | 1995; 2011 | N/A (journal) | 682; 299 | Archambault 2011 (abstract, via search results): preserving the mental map "had little influence" on error rate/response time; a 2013 paper by the same group instead reports a benefit for orientation tasks → the evidence is **not consistent** | O(1) (set `fx/fy/fz`) | Yes (d3-force supports `fx`,`fy`) | 82 | A |
| ForceAtlas2 | Jacomy, Venturini, Heymann, Bastian | PLOS ONE | 2014 | N/A (journal) | 2954 | From the paper: benchmark of 68 networks (5–23,133 nodes); average time to reach 90% quality: Yifan Hu 333 ms, FA2 638 ms, FA2-LinLog 1,184 ms, FR 20,201 ms; to reach 50%: FA2 68 ms, Yifan Hu 98 ms, FR 7,853 ms. The paper states explicitly that the result "is not deterministic" (depends on the initial state) | O(n log n) with Barnes–Hut | Yes (Gephi; official Java code) | 82 | A |
| Hierarchical edge bundling | Holten, "Hierarchical Edge Bundles" | IEEE TVCG (InfoVis) | 2006 | N/A (journal) | 1171 | Not verified | O(E) splines | Yes (d3 has an example) | 73 | B |
| Stress majorization | Gansner, Koren, North, "Graph Drawing by Stress Majorization" | Graph Drawing | 2004 | Not verified (a secondary source lists GD = A, not cross-checked with the portal) | 495 | Not verified | Needs all-pairs distances, O(n²) memory | Limited in JS | 66 | C |
| sfdp / Yifan Hu multilevel | Hu, "Efficient, high-quality force-directed graph drawing" | Not verified | Not verified | N/A | Not verified | Only indirect figures from the FA2 benchmark above | Multilevel, hard to implement | Graphviz (no verified JS implementation) | 65 | C |
| Force-directed edge bundling | Holten & van Wijk | Computer Graphics Forum (EuroVis) | 2009 | N/A (journal) | 681 | Not verified | Edge-pair interactions, heavy | Limited | 57 | C |

Further reading (metadata verified, not scored): Brandes & Mader, "A Quantitative Comparison of Stress-Minimization Approaches for Offline Dynamic Graph Drawing", GD 2011, 71 citations; Beck, Burch, Diehl, Weiskopf, "A Taxonomy and Survey of Dynamic Graph Visualization", CGF 2017, 377 citations.

Remark: within the galaxy of **one** user, planet positions are already decided by P1; dependencies should only be drawn lines and must **not** pull planets. A force layout is only needed for Phase 3 (the developer network).

### P3 — Camera navigation between scales

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **Optimal zoom–pan path (van Wijk & Nuij)** | "Smooth and efficient zooming and panning" | IEEE InfoVis | 2003 | Not verified | 130 | From the paper §6: 26 users tuned it themselves; mean ρ 1.42 (SD 0.47), mean V 0.90 (SD 0.43); ρ and V are not correlated; the variation is large so it "has to be customizable". This is a parameter-selection experiment, **not** a comparison against a baseline | Closed-form (cosh/sinh/tanh) | Yes (`d3.interpolateZoom`, default ρ √2, with a recommended `duration`) | 87 | A |
| Overview+detail (minimap) | Cockburn, Karlson, Bederson, "A review of overview+detail, zooming, and focus+context interfaces" | ACM Computing Surveys | 2008 (S2 lists 2009) | N/A (journal) | 819 | Not verified (metadata only) | Secondary UI | Yes (common pattern) | 78 | B |
| Linear lerp + easing (baseline) | No paper | — | — | — | — | — | Lowest | Yes | 63 | C |
| Speed-dependent automatic zooming | Igarashi & Hinckley | ACM UIST | 2000 | Not verified | 216 | Not verified | Medium | Limited | 61 | C |

### P4 — Is 3D effective?

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **"2.5D": the data lies on a thin disc, 3D is for presentation only; with a 2D map fallback + search/filter + label LOD** | Synthesised from the 4 papers below | — | — | — | — | See each row | Low (the layout is inherently 2D) | Yes | 84 | A |
| Pure 2D | Cockburn & McKenzie, "Evaluating the effectiveness of spatial memory in 2D and 3D physical and virtual environments" | CHI | 2002 | Not verified | 318 | Abstract (via search results): performance **decreases** when a third dimension is added, in both the physical and the virtual models; users find interfaces with more dimensions more "cluttered". No specific figures could be obtained | Low | Yes | 79 | B |
| 3D city/galaxy metaphor | Wettel, Lanza, Robbes, "Software systems as cities: a controlled experiment" | ICSE | 2011 | Not verified | 251 | ICSE abstract: 41 participants, 4 locations / 3 countries, "statistically significant" increase in correctness and decrease in completion time. The authors' project page: +24% correctness, −12% time compared with Eclipse + a metrics spreadsheet (**could not be cross-checked against the results table in the paper**) | High | CodeCity (research tool) | 77 | B |
| Full volumetric 3D graph layout | Ware & Mitchell, "Visualizing graphs in three dimensions" | ACM Trans. Applied Perception | 2008 | N/A (journal) | 203 | Abstract (via the UNH repository, search results): skilled people can trace paths in graphs of up to 1,000 nodes with error < 10% **when high-resolution stereo + motion cues are available**. Ordinary screens have no stereo | High | Yes (3d-force-graph) | 63 | C |

Further reading: Tavanti & Lind, "2D vs 3D, implications on spatial memory", IEEE InfoVis 2001, 180 citations — result: Not verified. Wettel & Lanza, "Visualizing Software Systems as Cities", VISSOFT 2007, 330 citations. "Software Galaxies" (anvaka/pm, GitHub, MIT, 1.8k stars; layout computed offline with ngraph.offline.layout / ngraph.native) is a production precedent, **not a paper**, and has no user evaluation.

Conclusion from the evidence: CodeCity's measured benefit comes from the metaphor + a clear metric mapping on specific tasks, and does not prove that "3D is better than 2D" in general; the two spatial memory studies give mixed/unfavourable results for 3D; the benefit of 3D for graphs requires stereo + motion. Therefore: keep 3D for the experience, but all information must be readable from a top-down view.

### P5 — Animated transition & Time Machine

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|
| **User-controlled slider + stable positions (append-only) + staged enter transition** | Heer & Robertson, "Animated Transitions in Statistical Data Graphics"; Tversky, Morrison, Bétrancourt, "Animation: can it facilitate?" | IEEE TVCG (InfoVis); IJHCS | 2007; 2002 | N/A (journal) | 582; 1949 | Heer & Robertson (abstract): 2 controlled experiments, animated transitions "can significantly improve graphical perception". Tversky et al. (via search results): animation often fails because it is too fast/complex (Apprehension Principle); interactivity can remedy this | Low–medium | Yes (GSAP timeline) | 86 | A |
| **Static trace / small multiples as a complement for analysis and Comparison** | Robertson, Fernandez, Fisher, Lee, Stasko, "Effectiveness of Animation in Trend Visualization" | IEEE TVCG (InfoVis) | 2008 | N/A (journal) | 436 | From the abstract (Microsoft Research page): animation "is the fastest technique for presentation" but "does lead to many participant errors"; "Animation is the least effective form for analysis"; the two static forms are "significantly faster than animation"; small multiples are "more accurate" | Low | Yes | 80 | A |
| Animation vs small multiples for dynamic graphs | Archambault, Purchase, Pinaud | IEEE TVCG | 2011 | N/A (journal) | 299 | Abstract (via search results): small multiples are faster than animation on all 5 tasks; but produce more errors on the task of identifying nodes/edges added in the same timeslice | — | — | (evidence) | — |
| Autoplay animation only | — | — | — | — | — | Refuted by Robertson et al. for analysis purposes | Lowest | Yes | 75 | B |

---

## 3. Verification log

| Item | How it was verified | Status |
|---|---|---|
| Title/authors/year/venue/citations of 27 papers | Semantic Scholar Graph API `paper/batch` by DOI, 2026-12-22 | Verified (27/28 DOIs returned a result) |
| DOI `10.1109/TVCG.2008.59` (Elmqvist & Tsigas, occlusion taxonomy — from memory) | The API returned null | Not verified → **not used** as evidence |
| Hu, "Efficient, high-quality force-directed graph drawing" | Not looked up | Not verified (venue, year, citations) |
| Bridson — content | Read the original PDF (cs.ubc.ca) | Verified: O(N), k=30, 3 steps |
| van Wijk & Nuij — content | Read the original PDF (vanwijk.win.tue.nl) pages 1–8 | Verified: formula (9), n=26, ρ=1.42±0.47, V=0.90±0.43 |
| ForceAtlas2 — benchmark, non-determinism, code | PLOS ONE page | Verified |
| Robertson et al. — abstract | Microsoft Research page | Verified |
| Heer & Robertson — abstract | idl.uw.edu | Verified at abstract level; staging/duration details: Not verified |
| Wettel et al. — abstract | ICSE 2011 page | Verified; the 24%/12% figures come only from the authors' page (wettel.github.io, via search); the paper PDF returned 404/403 |
| Cockburn & McKenzie, Ware & Mitchell, Archambault et al., Tversky et al. — results | Only via snippets/abstracts in search results; the PDF/landing page was blocked or unreadable | Abstract level, **full text not read** |
| FR 1991, Barnes–Hut 1986, Vogel 1979, Wang 2006, Balzer 2005, Dwyer 2005, Gansner 2004, Holten 2006/2009, Misue 1995, Igarashi 2000, Tavanti 2001, Cockburn review, Beck 2017, Brandes 2011 — measured results | Content not fetched | Metadata only; Measured result: Not verified |
| d3-force, d3-force-3d, d3-interpolate, d3-hierarchy | Official d3js.org docs and GitHub READMEs | Verified the quotes above |
| CORE rank of every conference | portal.core.edu.au → HTTP 403 | Not verified |
| Evidence on motion sickness on flat screens | No paper was searched for/read | Not verified — the reduced-motion recommendation below is engineering practice, not a verified research result |
| Citation count | Semantic Scholar only; not cross-checked with Google Scholar | — |

---

## 4. Recommended methods & repo mapping

### R1 (A, 86) — Append-only Vogel spiral for planets

- **Problem:** P1 + Time Machine stability + determinism.
- **Evidence:** Vogel 1979 (phyllotaxis model); d3-force chooses phyllotaxis for the initial positions because of its "deterministic, uniform distribution" (official docs).
- **File/function:** `packages/galaxy-engine/algorithms/layout.ts: layoutGalaxy(repos: Repo[], seed: string): PlanetPosition[]`; PRNG in `packages/galaxy-engine/algorithms/prng.ts: seededRandom(seed)`.
- **Steps:**
  1. Sort repos by `(created_at, id)` — a total, stable order.
  2. For the nth planet with radius `ρ_n` (from stars, clamped): `A_n = A_{n-1} + (k·ρ_n)²`, `r_n = sqrt(A_n)`, `θ_n = n · 2.39996323` (golden angle, rad) `+ θ_0(seed)`. The position depends only on planets 0..n.
  3. `y_n` = small jitter from the hash `(seed, repo.id)` to give the disc some thickness; do not use `Math.random()`.
  4. Check for overlaps with a spatial hash grid; if planet n touches an existing planet, **only push planet n** outwards along the radius (keeping it append-only).
  5. Seed = hash of the GitHub user id (not the login, because the login can change).
- **Expected benefit:** O(n) + grid; layout of 5,000 planets < 10 ms on a laptop — **Estimated impact**. The displacement of existing planets when a repo is added = 0 by construction.
- **Risks/trade-offs:** The cumulative-area formula is not proven to be overlap-free with widely differing radii → step 4 and tests are mandatory. The shape is a sunflower disc and has no "spiral arms" of its own — spiral arms are only shader/particle decoration. A deleted repo leaves a hole (accept it, or treat it as a dead planet).
- **Optional Phase 2 (A, 83):** a "cluster by language" mode using `d3-hierarchy` `pack()` — for the static view only, not used in the Time Machine because repacking makes planets jump.
- **Bridson (B, 78):** only used for the decorative star field / asteroids in `packages/galaxy-engine/generators`, not for planets.

### R2 (A, 87) — Camera fly-to following van Wijk & Nuij

- **Problem:** P3.
- **Evidence:** the InfoVis 2003 paper (closed-form optimal path; a 26-person experiment giving ρ≈1,42, V≈0.90); `d3.interpolateZoom` implements the paper faithfully, default ρ √2, with a built-in recommended `duration`.
- **File/function:** `packages/galaxy-engine/physics/cameraPath.ts: flyToPath(from: View, to: View): { at(t): View; duration: number }` with `View = [cx, cz, w]`; used in `apps/web/components/CameraRig.tsx`.
- **Steps:**
  1. Represent the view by the look-at point on the galaxy plane `(cx, cz)` and the visible width `w = 2·d·tan(fov/2)`.
  2. `const i = d3.interpolateZoom(from, to)`; a GSAP tween `t: 0→1` over `i.duration × speedFactor`; each frame set the target and camera distance from `i(t)`. Keep the tilt/azimuth unchanged or lerp them separately.
  3. The user drags/scrolls midway → cancel the tween immediately.
  4. `prefers-reduced-motion` → replace the fly with a cross-fade; allow `speedFactor` to be adjusted (the paper says the parameters must be customisable).
  5. Always provide a "Back to galaxy" button and the Esc key.
- **Expected benefit:** long-distance transitions do not "slide for a long time at a deep zoom level" as with a linear lerp (the argument of the paper's §1); feels smoother — **Estimated impact**, the paper makes no quantitative comparison against a baseline.
- **Risks:** the model is a 2D map; the 3D rotation component is outside the paper. Adds a dependency on `d3-interpolate` (small); if you do not want an extra dependency, the paper's formula (9) is about 20 lines.

### R3 (A, 86 / 82) — Phase 3: precomputed `d3-force-3d` + pinning existing nodes; in a single galaxy, links do not pull planets

- **Problem:** P2.
- **Evidence:** FR 1991 and Barnes–Hut 1986 (foundations); d3 docs: Barnes–Hut θ=0.9, O(n log n), LCG random source with a fixed seed, phyllotaxis init; the FA2 benchmark shows plain FR is much slower (20,201 ms versus 638 ms on average), so using an implementation with Barnes–Hut is **mandatory**. Misue 1995 / Archambault 2011 on the mental map.
- **File/function:** `packages/galaxy-engine/physics/networkLayout.ts: layoutNetwork(nodes, links, prev?: Map<id, Vec3>): Map<id, Vec3>`; `packages/galaxy-engine/algorithms/links.ts: visibleLinks(selection, links)`.
- **Steps:**
  1. Single galaxy: draw dependencies as curves, showing only the links of the hovered/selected planet (details on demand). No bundling in the MVP.
  2. Phase 3: run the simulation in a Web Worker, `simulation.stop()` then a fixed `tick(300)`; nodes in sorted id order; do not use the internal timer.
  3. As the network grows: assign `fx/fy/fz` to nodes already present in `prev`, leaving only new nodes free; new nodes are initialised at the centroid of their neighbours.
  4. Cache the result by `(snapshot hash)`.
- **Expected benefit:** layout of a few thousand nodes in a few hundred ms — **Estimated impact**; existing nodes move by 0 when pinned.
- **Risks:** pinning everything makes layout quality degrade gradually over time (needs a manual, animated "re-layout"); the evidence for the mental-map benefit is not consistent; floating point on different engines may differ in the last bit → golden tests compare with an epsilon or store the computed coordinates. ForceAtlas2 (A, 82) is the fallback option if cluster quality is poor, but the paper itself admits it is not deterministic and the JS implementation is 2D.

### R4 (A, 84) — 2.5D + 2D fallback + search/filter

- **Problem:** P4.
- **Evidence:** Cockburn & McKenzie 2002 (3D reduces spatial memory performance); Ware & Mitchell 2008 (the benefit of 3D requires stereo + motion); Wettel et al. 2011 (the metaphor helps on specific tasks).
- **File/function:** R1 already gives 2D coordinates; `apps/web/components/GalaxyMap2D.tsx` (reuses `layoutGalaxy`), `apps/web/components/SearchBar.tsx`, `apps/web/components/PlanetLabels.tsx`.
- **Steps:** the default camera is tilted, looking from above; billboard labels only for the top-N by stars + the hovered planet (LOD); search → calls `flyToPath`; the language filter dims the other planets; a button to switch to the 2D map (which is also the fallback when WebGL is unavailable and the keyboard-accessible list).
- **Expected benefit:** less occlusion and disorientation — **Estimated impact**.
- **Risks:** less "wow" than a volumetric layout; the two views must be kept in sync (they share the same coordinate source, so the cost is low).

### R5 (A, 86 / 80) — Time Machine: scrub + stable positions + staged; Comparison: side-by-side

- **Problem:** P5.
- **Evidence:** Robertson et al. 2008 (animation is fast for presentation but error-prone, and the worst for analysis); Heer & Robertson 2007 (animated transitions improve graphical perception); Tversky et al. 2002 (needs a moderate speed + interactivity); Archambault et al. 2011.
- **File/function:** `packages/galaxy-engine/algorithms/timeline.ts: snapshotAt(repos, t): PlanetState[]` (a pure function: filter `created_at ≤ t`, interpolate stars); `apps/web/components/TimeMachine.tsx`.
- **Steps:**
  1. The layout is computed **once** for the whole history (R1); `snapshotAt` only decides visibility and size → planets never change position.
  2. A draggable slider with play/pause and adjustable speed; not autoplay only.
  3. Staged: new planets scale in + glow first, and only then do existing planets grow.
  4. Include a static chart (number of repos / stars over time) as the slider track — the "trace" version for analysis.
  5. Galaxy Comparison = two canvases side by side, same scale, same time slider (small multiples).
- **Expected benefit:** viewers can track planets over time (object constancy), with fewer trend-reading errors than autoplay — **Estimated impact** inferred from the papers, not measured on GitGalaxy.
- **Risks:** interpolating stars over time needs historical data (the GitHub API does not provide cheap stars-over-time) → the MVP only uses `created_at`/`pushed_at`.

---

## 5. Benchmark / test plan

Located in `packages/galaxy-engine/algorithms/__tests__/` (Vitest), with data generated by a seeded PRNG.

| Test | How it is measured | Proposed threshold (Estimated, needs calibration) |
|---|---|---|
| Layout time | `layoutGalaxy` with n = 100 / 1,000 / 5,000, skewed radius distribution (power-law), median of 20 runs | < 1 ms / < 5 ms / < 20 ms |
| Overlap count | Iterate over pairs via the spatial hash: `dist < r_i + r_j + margin` | = 0 for every n and every seed tried (property test with 100 seeds) |
| Determinism | Golden file: `layoutGalaxy(fixture, seed)` compared with the committed JSON; run twice in 1 process and on CI (a different Node version) | Equal within epsilon 1e-9 |
| Independence from input order | Shuffle `repos` before the call | Identical result |
| Layout stability (Time Machine) | For t₁ < t₂: `mean‖p_i(t₂) − p_i(t₁)‖ / galaxy diameter` over the planets that exist in both | = 0 for R1; < 0.01 for the network with pinning |
| Network layout (Phase 3) | 500 / 2,000 / 10,000 nodes, 300 ticks in a Worker | Record a baseline; do not block the main thread |
| Camera path | `flyToPath(a,b).at(0) = a`, `.at(1) = b`; `w(t)` is continuous; compare with `d3.interpolateZoom` if self-implemented | Error < 1e-6 |
| FPS | Scenes of 1,000 and 5,000 planets (instanced), measure frame time during fly-to | P95 frame time < 16.7 ms at 1,000 planets |
| Variant comparison | Baseline: random + forceCollide; A: append-only Vogel; B: d3 pack by language; C: Bridson r=2·r_max | Table: time, overlap, stability, galaxy radius (compactness) |
| Usability (manual, 5 people) | Tasks "find repo X", "which repo has the most stars in year Y" in 3D vs the 2D map, scrub vs autoplay | Record time + errors; no threshold |

---

## 6. References

Citations: Semantic Scholar, 2026-12-22. CORE: Not verified for every conference (portal 403); N/A for journals. URLs are DOI resolvers unless stated otherwise. "Official GitHub: N/A" means I could not find/verify an official repo.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Fast Poisson disk sampling in arbitrary dimensions | R. Bridson | 2007 | SIGGRAPH (sketches) | Not verified | 747 | 10.1145/1278780.1278807 | https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph07-poissondisk.pdf | N/A (the paper mentions "accompanying prototype code", link not verified) | No timing table; O(N) analysis | O(N) Poisson disk in any number of dimensions, k=30 |
| 2 | A better way to construct the sunflower head | H. Vogel | 1979 | Mathematical Biosciences | N/A | 391 | 10.1016/0025-5564(79)90080-4 | https://doi.org/10.1016/0025-5564(79)90080-4 | N/A | Not verified | Phyllotaxis model r∝√n, golden angle |
| 3 | Visualization of large hierarchical data by circle packing | W. Wang, H. Wang, G. Dai, H. Wang | 2006 | CHI | Not verified | 221 | 10.1145/1124772.1124851 | https://doi.org/10.1145/1124772.1124851 | N/A (implemented in d3-hierarchy) | Not verified | Front-chain circle packing |
| 4 | Voronoi treemaps | M. Balzer, O. Deussen | 2005 | IEEE InfoVis | Not verified | 198 | 10.1109/INFVIS.2005.1532128 | https://doi.org/10.1109/INFVIS.2005.1532128 | N/A | Not verified | Treemap with polygonal cells |
| 5 | Fast Node Overlap Removal | T. Dwyer, K. Marriott, P. J. Stuckey | 2005 | Graph Drawing | Not verified | 157 | 10.1007/11618058_15 | https://doi.org/10.1007/11618058_15 | N/A | Not verified | Constraint-based overlap removal |
| 6 | Graph drawing by force-directed placement | T. M. J. Fruchterman, E. Reingold | 1991 | Software: Practice & Experience | N/A | 7168 | 10.1002/spe.4380211102 | https://doi.org/10.1002/spe.4380211102 | N/A | Not verified | The classic force-directed layout |
| 7 | A hierarchical O(N log N) force-calculation algorithm | J. Barnes, P. Hut | 1986 | Nature | N/A | 3869 | 10.1038/324446a0 | https://doi.org/10.1038/324446a0 | N/A | Not verified | Tree-based force approximation |
| 8 | ForceAtlas2, a Continuous Graph Layout Algorithm for Handy Network Visualization Designed for the Gephi Software | M. Jacomy, T. Venturini, S. Heymann, M. Bastian | 2014 | PLOS ONE | N/A | 2954 | 10.1371/journal.pone.0098679 | https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0098679 | https://github.com/gephi/gephi (LayoutPlugin/forceAtlas2); benchmark: https://github.com/medialab/benchmarkForceAtlas2 | 68 networks, 5–23,133 nodes; QO time: YH 333 ms, FA2 638 ms, FR 20,201 ms | Continuous layout, integrated Barnes–Hut, LinLog |
| 9 | Graph Drawing by Stress Majorization | E. Gansner, Y. Koren, S. North | 2004 | Graph Drawing | Not verified | 495 | 10.1007/978-3-540-31843-9_25 | https://doi.org/10.1007/978-3-540-31843-9_25 | N/A | Not verified | Stress majorization for graph drawing |
| 10 | Force-Directed Edge Bundling for Graph Visualization | D. Holten, J. J. van Wijk | 2009 | Computer Graphics Forum | N/A | 681 | 10.1111/j.1467-8659.2009.01450.x | https://doi.org/10.1111/j.1467-8659.2009.01450.x | N/A | Not verified | Bundling without a hierarchy |
| 11 | Hierarchical Edge Bundles: Visualization of Adjacency Relations in Hierarchical Data | D. Holten | 2006 | IEEE TVCG | N/A | 1171 | 10.1109/TVCG.2006.147 | https://doi.org/10.1109/TVCG.2006.147 | N/A | Not verified | Hierarchy-based bundling |
| 12 | Layout Adjustment and the Mental Map | K. Misue, P. Eades, W. Lai, K. Sugiyama | 1995 | J. Visual Languages and Computing | N/A | 682 | 10.1006/jvlc.1995.1010 | https://doi.org/10.1006/jvlc.1995.1010 | N/A | Not verified | The mental map concept |
| 13 | Animation, Small Multiples, and the Effect of Mental Map Preservation in Dynamic Graphs | D. Archambault, H. Purchase, B. Pinaud | 2011 | IEEE TVCG | N/A | 299 | 10.1109/TVCG.2010.78 | https://doi.org/10.1109/TVCG.2010.78 | N/A | User study (detailed figures: Not verified) | Small multiples are faster; the mental map has little influence |
| 14 | A Quantitative Comparison of Stress-Minimization Approaches for Offline Dynamic Graph Drawing | U. Brandes, M. Mader | 2011 | Graph Drawing | Not verified | 71 | 10.1007/978-3-642-25878-7_11 | https://doi.org/10.1007/978-3-642-25878-7_11 | N/A | Not verified | Comparison of dynamic layout stabilisation strategies |
| 15 | A Taxonomy and Survey of Dynamic Graph Visualization | F. Beck, M. Burch, S. Diehl, D. Weiskopf | 2017 | Computer Graphics Forum | N/A | 377 | 10.1111/cgf.12791 | https://doi.org/10.1111/cgf.12791 | N/A | Survey | Classification of dynamic graph vis |
| 16 | Smooth and efficient zooming and panning | J. J. van Wijk, W. A. A. Nuij | 2003 | IEEE InfoVis | Not verified | 130 | 10.1109/INFVIS.2003.1249004 | https://vanwijk.win.tue.nl/zoompan.pdf | N/A (implemented in d3-interpolate) | 26 people: ρ=1.42±0.47; V=0.90±0.43 | Closed-form optimal zoom–pan path |
| 17 | A review of overview+detail, zooming, and focus+context interfaces | A. Cockburn, A. K. Karlson, B. Bederson | 2008 (S2: 2009) | ACM Computing Surveys | N/A | 819 | 10.1145/1456650.1456652 | https://doi.org/10.1145/1456650.1456652 | N/A | Review | Synthesis of the evidence on multi-scale interface styles |
| 18 | Speed-dependent automatic zooming for browsing large documents | T. Igarashi, K. Hinckley | 2000 | ACM UIST | Not verified | 216 | 10.1145/354401.354435 | https://doi.org/10.1145/354401.354435 | N/A | Not verified | Automatic zoom based on scroll speed |
| 19 | Software systems as cities: a controlled experiment | R. Wettel, M. Lanza, R. Robbes | 2011 | ICSE | Not verified | 251 | 10.1145/1985793.1985868 | https://2011.icse-conferences.org/content/software-systems-cities-controlled-experiment.html | N/A | 41 people; +24% correctness, −12% time (authors' page, not cross-checked with the paper) | Controlled experiment for the 3D city metaphor |
| 20 | Visualizing Software Systems as Cities | R. Wettel, M. Lanza | 2007 | VISSOFT | Not verified | 330 | 10.1109/VISSOF.2007.4290706 | https://doi.org/10.1109/VISSOF.2007.4290706 | N/A | N/A | Proposes CodeCity |
| 21 | Evaluating the effectiveness of spatial memory in 2D and 3D physical and virtual environments | A. Cockburn, B. McKenzie | 2002 | CHI | Not verified | 318 | 10.1145/503376.503413 | https://doi.org/10.1145/503376.503413 | N/A | User study (figures: Not verified) | Adding a third dimension reduces performance |
| 22 | 2D vs 3D, implications on spatial memory | M. Tavanti, M. Lind | 2001 | IEEE InfoVis | Not verified | 180 | 10.1109/INFVIS.2001.963291 | https://doi.org/10.1109/INFVIS.2001.963291 | N/A | Not verified | Not verified |
| 23 | Visualizing graphs in three dimensions | C. Ware, P. Mitchell | 2008 | ACM Trans. Applied Perception | N/A | 203 | 10.1145/1279640.1279642 | https://scholars.unh.edu/ccom/467 | N/A | ≤1,000 nodes, error <10% with hi-res stereo + motion (abstract) | The benefit of 3D for graphs depends on depth cues |
| 24 | Animated Transitions in Statistical Data Graphics | J. Heer, G. Robertson | 2007 | IEEE TVCG (Proc. InfoVis) | N/A | 582 | 10.1109/TVCG.2007.70539 | https://idl.uw.edu/papers/animated-transitions | N/A | 2 controlled experiments (figures: Not verified) | Animated/staged transitions improve graphical perception |
| 25 | Effectiveness of Animation in Trend Visualization | G. Robertson, R. Fernandez, D. Fisher, B. Lee, J. Stasko | 2008 | IEEE TVCG | N/A | 436 | 10.1109/TVCG.2008.125 | https://www.microsoft.com/en-us/research/publication/effectiveness-of-animation-in-trend-visualization/ | N/A | User study (qualitative in the abstract) | Animation is the worst for analysis; static is faster |
| 26 | Animation: can it facilitate? | B. Tversky, J. Morrison, M. Bétrancourt | 2002 | Int. J. Human-Computer Studies | N/A | 1949 | 10.1006/ijhc.2002.1017 | https://doi.org/10.1006/ijhc.2002.1017 | N/A | Review | Congruence & Apprehension Principle |
| 27 | D³ Data-Driven Documents | M. Bostock, V. Ogievetsky, J. Heer | 2011 | IEEE TVCG | N/A | 3623 | 10.1109/TVCG.2011.185 | https://doi.org/10.1109/TVCG.2011.185 | https://github.com/d3/d3 (repo page not fetched) | N/A | The foundation of d3-force / d3-hierarchy / d3-interpolate |

Production sources (not papers): d3-force (https://d3js.org/d3-force/simulation, https://d3js.org/d3-force/many-body), d3-interpolate zoom (https://d3js.org/d3-interpolate/zoom), d3-hierarchy pack (https://d3js.org/d3-hierarchy/pack), d3-force-3d (https://github.com/vasturiano/d3-force-3d), Software Galaxies (https://github.com/anvaka/pm).
