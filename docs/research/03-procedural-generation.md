# 03 — Deterministic Procedural Generation (`packages/galaxy-engine/generators`, `shaders`)

> Research date: 2026-12-22. Scope: seeded randomness (JS + GLSL), planet surface noise, atmosphere, galaxy shape, data → visual mapping.
> The repo is currently empty (greenfield), so every "file/function" below is a **planned location**, not code that already exists.
> Conventions: **"Not verified"** = could not be verified from the original source in this session. **"Estimated impact"** = the author's estimate, NOT a benchmark.
> Citation: **S2** = Semantic Scholar Graph API, **CR** = Crossref `is-referenced-by-count`; both retrieved on 2026-12-22. S2 returned 429 for some papers, so those papers only have a CR count (usually lower than S2/Google Scholar).
> CORE: looked up at `portal.core.edu.au/conf-ranks`, source **ICORE2026**. CORE only ranks conferences; journals are marked **N/A**.

---

## 1. Problems

| # | Problem | Why it matters for GitGalaxy |
|---|--------|-------------------------------|
| P1 | Deterministic seeded randomness in JS and GLSL | The spec requires the same repo ID → the same planet on every visit, device and browser. `Math.random()` cannot be seeded; hashes of the `fract(sin(dot(...)))` kind depend on each GPU's `sin` precision. |
| P2 | Procedural planet surface in the shader | Needs seamless noise on a sphere, at a cost low enough for the 60 FPS / 1000+ planets KPI. |
| P3 | Atmosphere + lighting for small, stylized planets | Decides whether physically based scattering is needed or a Fresnel rim is enough. |
| P4 | Galaxy shape | Place planets/stars along spiral arms, stable when the user adds a new repo. |
| P5 | Mapping data → visual variables | Whether `R = Rmin + k·log10(1+stars)` is perceptually sound; a language colour table that is distinguishable and colour-blind safe; brightness encoding. |

---

## 2. Candidate methods

Scoring scale (0–100): Scientific credibility 20 · Experimental evidence 20 · Production adoption 15 · Performance 15 · Compatibility 15 · Simplicity 10 · Maintenance 5. Tier: S 90–100, A 80–89, B 70–79, C < 70. Scores are the author's assessment based on the sources read, not measurements.

### P1 — Deterministic PRNG / hash

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (from source) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **PCG-style integer hash `pcg3d`/`pcg4d` (stateless, counter-based)** shared by TS and GLSL ES 3.00 `uint` | Jarzynski & Olano, "Hash Functions for GPU Rendering" | JCGT 9(3) | 2020 | N/A (journal) | S2: 13 | Measured >100 hash variants; quality = number of TestU01 BigCrush tests failed (0–160), speed measured on GTX 1080 / UE 4.19 (median of 5 runs). `pcg3d`, `pcg4d` lie on the Pareto frontier at the high-quality end (≈0 tests failed per Figure 2). Conclusion: for (N→N) use `pcg3d`, `pcg4d` | A few 32-bit multiply/add/xor operations | Low (7 lines) | Yes (pcg3d originates from Epic Games/UE4 according to Table 1 of the paper) | 90 | **S** |
| xoshiro128\*\*/++ seeded with SplitMix (stateful stream, JS only) | Blackman & Vigna, "Scrambled Linear Pseudorandom Number Generators"; the prng.di.unimi.it page | ACM TOMS 47(4) | 2021 | N/A (journal) | S2: 191 · CR: 106 | Authors' page: xoshiro128++ is a "32-bit all-purpose generator", used "inside embedded hardware or GPUs"; recommends SplitMix to initialise the state. xoshiro256++ 0.58 ns/64 bit (CPU, the authors' figure) | 4×u32 state | Low–Medium | Yes | 88 | A |
| Philox (counter-based RNG) | Salmon, Moraes, Dror, Shaw, "Parallel random numbers: as easy as 1, 2, 3" | SC'11 | 2011 | A | S2: 370 · CR: 174 | Detailed figures: Not verified (full text not read) | Needs 32×32→64 mulhi, hard in JS/GLSL ES | Medium–High | Yes (outside the web) | 77 | B |
| Original PCG (64-bit LCG + permutation) | O'Neill, "PCG: A Family of Simple Fast Space-Efficient Statistically Good Algorithms for RNG" | Tech report HMC-CS-2014-0905 (submitted to ACM TOMS; the author's page does not say it was accepted) | 2014 | N/A | Not verified | Not verified (only the description page was read) | 64-bit multiply → needs BigInt in JS | Medium | Yes | 73 | B |
| SplitMix (used as a seeder) | Steele, Lea, Flood, "Fast splittable pseudorandom number generators" | OOPSLA 2014 | 2014 | A | CR: 31 · S2: Not verified | According to Vigna's page: SplitMix has the failure "Collision (256 GB)" | 64-bit | Low | Yes (JDK) | 72 | B |
| sfc32 | No peer-reviewed paper; practical source: `bryc/code` PRNGs.md | — | — | N/A | N/A | Secondary source: "passes PractRand, as well as Crush/BigCrush" | 4×u32 | Low | Common in JS | 69 | C |
| mulberry32 | No paper; `bryc/code` PRNGs.md | — | — | N/A | N/A | Secondary source: 32-bit state, period ~4 billion, "appears to skip a third of all 32-bit values" | 1×u32 | Very low | Common | 64 | C |
| `fract(sin(dot(p,k))*43758.5453)` ("trig" hash) | Measured in Jarzynski & Olano (hash `trig`, [Rey 1998]) | JCGT | 2020 | N/A | — | Paper: "trig are obviously bad, with visible banding, linear artifacts, and repeated patterns"; Figure 2 places `trig` in the >100/160 BigCrush tests failed region (the exact number is in the supplement — Not verified). GLSL ES 3.00 spec §4.5.1: trigonometric functions have "undefined precision" | Cheap | Very low | Common on Shadertoy | 35 | C |

Short comparison: GitGalaxy's real requirement is *random access by (repoId, channel)*, not a long stream → a stateless hash fits better than a stateful PRNG, and it is the only thing that runs **bit-exact** in both JS and GLSL (GLSL ES 3.00 §4.1.3: `highp uint` "exactly 32 bits", overflow "wrap"). xoshiro128 is only needed if a long CPU-side stream has to be generated later.

### P2 — Planet surface noise

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (from source) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Textureless 3D simplex noise, sampled as solid noise at the sphere's object-space position** | McEwan, Sheets, Richardson, Gustavson, "Efficient Computational Noise in GLSL"; code `stegu/webgl-noise` (MIT, 611 stars) | Journal of Graphics Tools 16(2) | 2012 | N/A (journal) | S2: 14 · CR: 7 | Abstract: uses no texture/LUT, runs on WebGL 1.0, performance "on par with previously presented GPU implementations"; README: texture-based is "still up to twice as fast" on desktop GPUs; requires `precision highp float`. No ms/sample figures | 1 call ≈ 4 gradients (3D simplex) | Low (copy 1 MIT file) | Yes | 85 | **A** |
| **fBm (sum of octaves) over the noise above, octave count by LOD** | Musgrave, Kolb, Mace, "The synthesis and rendering of eroded fractal terrains"; Perlin, "An image synthesizer" | SIGGRAPH '89; SIGGRAPH '85 | 1989; 1985 | A* | S2: 539 · CR: 179; CR: 1346 (S2 Perlin 1985: Not verified) | No realtime benchmark in the sources read | N octaves = N noise calls | Low | Yes (industry standard) | 84 | **A** |
| Improved classic gradient noise (quintic fade, 12 gradients) | Perlin, "Improving noise" | ACM TOG (Crossref container; SIGGRAPH 2002) | 2002 | A* (SIGGRAPH) | CR: 279 (S2: Not verified) | Lagae survey: Perlin noise does not have a Gaussian distribution and is "only weakly band-pass" | 8 gradients/sample in 3D | Low | Yes | 83 | A (alternative option) |
| Tiling simplex + flow noise `psrdnoise3` (with analytic derivative) | Gustavson & McEwan, "Tiling Simplex Noise and Flow Noise in Two and Three Dimensions"; `stegu/psrdnoise` (MIT, 335 stars) | JCGT 11(1) | 2022 | N/A | Not verified | README: compatible with GLSL 1.20/WebGL 1.0; no benchmark | ≈ simplex + derivative | Low | Yes | 80 | A (use if normals from the derivative are needed) |
| Cellular / Worley noise | Worley, "A cellular texture basis function" | SIGGRAPH '96 | 1996 | A* | S2: 396 · CR: 203 | Not verified | 3D: visits 27 neighbouring cells (estimate based on the standard algorithm) | Medium | Yes | 72 | B (reserved for the "crater" planet type) |
| Cube-sphere / UV 2D noise | (common technique) — Lagae et al. survey §5 | CGF 29(8) | 2010 | Not verified (Eurographics/CGF not found in ICORE2026) | S2: 234 · CR: 180 | Survey: parametrization causes distortion and "cannot hide the seams"; solid noise is "simple, memory consumption remains low" | 2D is cheaper than 3D | Medium–High (seam handling) | Yes | 62 | C |
| Domain warping `f(p + fbm(p + fbm(p)))` | Inigo Quilez, "Domain warping" (practical source, not peer-reviewed) | — | — | N/A | N/A | No measurements; per the article's code it needs 3–5 fBm calls | 3–5× fBm | Low | Yes (demoscene) | 54 | C for the MVP |
| Wavelet noise | Cook & DeRose, "Wavelet noise" | ACM TOG (SIGGRAPH 2005) | 2005 | A* (SIGGRAPH) | CR: 110 (S2: Not verified) | Lagae survey: wavelet noise is "generally slower than Perlin noise" (the survey's subjective comparison) | Needs a precomputed noise tile | High | Offline (film) | 58 | C |
| Gabor noise (sparse Gabor convolution) | Lagae, Lefebvre, Drettakis, Dutré, "Procedural noise using sparse Gabor convolution" | ACM TOG (SIGGRAPH 2009) | 2009 | A* (SIGGRAPH) | CR: 111 (S2: Not verified) | Survey: sparse convolution noise "remain slower for acceptable quality levels" | Many kernels/sample | High | Limited | 56 | C |

### P3 — Atmosphere / lighting

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (from source) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Schlick-style Fresnel rim `(1 − N·V)^p` on an additive shell + wrapped diffuse for the terminator** | Schlick, "An Inexpensive BRDF Model for Physically-based Rendering" (source of the Fresnel approximation; the paper does NOT discuss atmospheres) | CGF 13(3) | 1994 | Not verified | S2: 674 · CR: 357 | No benchmark for this use case | 1 dot + 1 pow / fragment | Very low | Yes (common in games/web 3D) | 85 | **A** |
| Scattering in the vertex shader without a LUT | O'Neil, "Accurate Atmospheric Scattering", GPU Gems 2 ch. 16 | Book (NVIDIA/Addison-Wesley) | 2005 | N/A | Not verified | Book chapter: reduced to about "2 x 3 x 5 x (1 + 1), or 60" operations/vertex; runs on Shader Model 2.0; gives no FPS for the GPU version | 60 operations/vertex | Medium | Yes (old) | 68 | C |
| Precomputed Atmospheric Scattering (4D LUT) | Bruneton & Neyret; code `ebruneton/precomputed_atmospheric_scattering` (has a WebGL2 demo) | CGF 27(4) (EGSR 2008) | 2008 | Not verified | CR: 71 (S2: Not verified) | LUT size / ms: Not verified | LUT precomputed **for each set of atmosphere parameters** | High | Yes (large engines) | 67 | C |
| Scalable sky & atmosphere LUT | Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" | CGF 39(4) (EGSR 2020) | 2020 | Not verified | S2: 22 · CR: 16 | Not verified (PDF > fetch limit) | Multiple LUTs + ray march | High | Yes (UE4, per the title/author) | 70 | B |
| Original scattering integral | Nishita, Sirai, Tadamura, Nakamae, "Display of the earth taking into account atmospheric scattering" | SIGGRAPH '93 | 1993 | A* | S2: 220 · CR: 93 | Offline | Double integral / pixel | High | Theoretical foundation | 60 | C |

**Answer to the question "is physically based scattering worth it?"** — Not for the MVP. Reasons: (1) LUT methods precompute for *one* set of atmosphere parameters; GitGalaxy has 1000+ planets with different parameters (inferred from the Bruneton/Hillaire design, not measured); (2) the planets are stylized and most occupy only a few dozen pixels; (3) solo dev, 30 days. O'Neil is only worth revisiting in Phase 3 for the *one* planet currently in focus.

### P4 — Galaxy shape / starfield

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (from source) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Logarithmic spiral arm `r = a·e^{bθ}` + Gaussian scatter around the arm + exponential disc radial distribution** | Astronomical basis: Freeman, "On the Disks of Spiral and S0 Galaxies" (exponential disc); the log-spiral is the standard arm model that Ringermacher & Mead use as a reference | ApJ 160 | 1970 | N/A | S2: 1701 · CR: 1784 | No graphics benchmark | O(N), closed-form | Very low | Yes (common approach) | 82 | **A** |
| **Vogel golden-angle spiral `θ_i = i·137.5°, r = c·√i`** for an even, non-overlapping distribution (core/bulge, fallback when there are few repos) | Vogel, "A better way to construct the sunflower head" | Mathematical Biosciences 44 | 1979 | N/A | S2: 391 · CR: 325 | — | O(N) | Very low | Yes | 82 | **A** |
| Ringermacher–Mead formula `r(φ) = A / log(B·tan(φ/2N))` (with bar) | Ringermacher & Mead, "A new formula describing the scaffold structure of spiral galaxies" | MNRAS 397(1) | 2009 | N/A | S2: 32 · CR: 32 | Abstract: compares pitch with Hubble type on 21 galaxies; N controls tightness, B controls the bar/bulge | O(N) | Low–Medium | Rarely used in graphics | 73 | B (Phase 3: morphological variety) |
| Poisson disk sampling (minimum distance between planets) | Bridson, "Fast Poisson disk sampling in arbitrary dimensions" | SIGGRAPH 2007 sketches | 2007 | A* (SIGGRAPH; sketch, not a full paper) | S2: 747 · CR: 416 | O(N) per the title/abstract; measurements: Not verified | O(N) | Medium | Yes | 78 | B (for N ≤ ~1000 simple rejection is enough) |
| Density wave (gradually rotating elliptical orbits) | Lin & Shu, "On the Spiral Structure of Disk Galaxies" (original theory); the common procedural version is a blog, not peer-reviewed | ApJ 140 | 1964 | N/A | S2: 908 · CR: 986 | — | Animate N orbits/frame | High | Demo | 65 | C |

### P5 — Data → visual variables

| Method | Paper/Source | Venue | Year | CORE | Citations | Measured result (from source) | Cost | Complexity | Production ready | Score | Tier |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Size: log radius `R = Rmin + k·log10(1+stars)` + clamp + legend + exact number on hover** | Cleveland & McGill, "Graphical Perception…"; Stevens, "On the psychophysical law" | JASA 79(387); Psychological Review 64(3) | 1984; 1957 | N/A | S2: 2052 · CR: 1281; S2: 3593 · CR: 2647 | Cleveland–McGill: the accuracy ordering is usually summarised as position → length/angle → **area → volume** → shading/saturation (read via secondary sources; full text not read) | 0 | Very low | Yes | 80 | **A** |
| Size: power-law radius (`r ∝ v^0.5` area-true; Flannery ≈ `v^0.57`) | Flannery, "The relative effectiveness of some common graduated point symbols…" | Canadian Cartographer / Cartographica 8(2) | 1971 | N/A | S2: 128 · CR: 79 | Exponent 0.57: only seen in secondary sources; the figure in the original paper is **Not verified** | 0 | Very low | Yes (cartography) | 68 | C for GitGalaxy (see the reason below) |
| **Colour: colour-blind safe qualitative Okabe–Ito palette (8 colours) for "colour-blind mode"** | Okabe & Ito, "Color Universal Design (CUD)" (web, 2002/2008); Wong, "Points of view: Color blindness" | Authors' page; Nature Methods 8(6) | 2008; 2011 | N/A | Wong — S2: 311 · CR: 357 | The Okabe–Ito page lists: vermilion, yellow, bluish green, sky blue, blue, reddish purple, orange (+ black). The full RGB values are in a figure/table — **Not verified** in this session (Nature paywall) | 0 | Very low | Yes | 84 | **A** |
| **Colour: keep the GitHub Linguist hue, normalise L/C in OKLCH** (fixed global table) | Ottosson, "A perceptual color space for image processing" (blog, not peer-reviewed); W3C CSS Color 4 defines `oklab()/oklch()`; `github-linguist/linguist` `languages.yml` (field `color`, optional) | Blog; W3C Candidate Recommendation Draft | 2020 | N/A | N/A | The author's article: hue RMS 0.49 (Oklab) vs 0.69 (CIELAB) vs 0.59 (CAM16-UCS); lightness RMS 0.20 vs 1.70 (CIELAB). Figures published by the author himself | 0 runtime (precompute) | Low | Yes (CSS, Photoshop, Unity per the author) | 80 | **A** (low scientific score, high adoption score) |
| Colour: ColorBrewer qualitative schemes | Harrower & Brewer, "ColorBrewer.org: An Online Tool for Selecting Colour Schemes for Maps" | The Cartographic Journal 40(1) | 2003 | N/A | S2: 1375 · CR: 920 | Not verified (maximum number of classes / colour-blind safe flag not read directly) | 0 | Very low | Yes | 79 | B |
| Colour: palette generated automatically by CIELAB distance | Glasbey et al., "Colour displays for categorical images"; Gramazio, Laidlaw, Schloss, "Colorgorical" | Color Research & Application 32(4); IEEE TVCG 23(1) | 2007; 2017 | N/A | S2: 43 · CR: 42; S2: 167 · CR: 149 | Not verified | Precompute | Medium | Yes (tool) | 74 | B |
| Limit on the number of rapidly distinguishable colours | Healey, "Choosing effective colours for data visualization" | IEEE Visualization '96 | 1996 | A (IEEE VIS) | S2: 356 · CR: 130 | The specific limit figure: **Not verified** in this session | — | — | — | (supporting evidence) | — |
| Crowdsourced replication | Heer & Bostock, "Crowdsourcing graphical perception" | CHI 2010 | 2010 | A* | S2: 968 · CR: 589 | Abstract: "We replicate previous studies of spatial encoding and luminance contrast"; includes a new experiment on rectangular area | — | — | — | (supporting evidence) | — |

Why log beats power-law here: stars on GitHub range from 0 to hundreds of thousands. With `r ∝ √stars`, the radius ratio between a 400k-star repo and a 1-star repo is ~632:1; with `∛stars` it is ~74:1 (arithmetic, not a measurement) — neither can be rendered in the same scene. Log compresses this range to ~5.6 units. The price: **viewers cannot read ratios from size** (and in 3D perspective, size is also confounded with depth). So size should only be treated as an *ordinal* channel, and the exact number must be available in the label/tooltip.

---

## 3. Verification log

| Source | How it was verified | Result |
|---|---|---|
| 30 DOIs in the References section | Crossref REST API `api.crossref.org/works/{doi}` | Title / authors / year / container match for all 30 DOIs. |
| Citation count | Semantic Scholar `graph/v1/paper/batch` (2026-12-22) | Returned 25/32 records; Musgrave 1989 was retrieved afterwards via the search endpoint (S2 records the proceedings DOI 10.1145/74333.74337). Not returned: Steele 2014, Perlin 1985, Perlin 2002, Lagae 2009 (Gabor), Cook & DeRose 2005, Bruneton & Neyret 2008, Gustavson & McEwan 2022, O'Neill 2014 → S2 "Not verified", the Crossref count is used where available. The S2 search endpoint returned 429 almost continuously. |
| Jarzynski & Olano 2020 | Downloaded the official PDF `jcgt.org/published/0009/03/02/paper.pdf`, read the text | Confirmed: TestU01 BigCrush 160 tests; GTX 1080 + UE 4.19, 1280×720, median of 5 runs; the `pcg3d`/`pcg4d` code; the list of recommendations in §7. The exact figures for each hash are in the supplement — **not read**. The 1→1 `pcg` code is outside the part that was read — **not verified**, so this document only uses `pcg3d`. JCGT does not issue DOIs (no DOI found). |
| GLSL ES 3.00 spec (Khronos registry PDF) | Read the text of §4.1.3, §4.5.1 | "Highp unsigned integers have exactly 32 bits of precision"; overflow "wrap"; `a+b, a-b, a*b` "Correctly rounded"; trigonometric functions "undefined precision". |
| xoshiro / SplitMix | Authors' page `prng.di.unimi.it` | Confirmed the recommendation and the speed table. The page does not use the word "BigCrush" for xoshiro256++ (it only says "pass all tests we are aware of"). |
| PCG (O'Neill) | `pcg-random.org/paper.html` | Tech report HMC-CS-2014-0905; submitted to TOMS, the page does not say it was accepted → treated as **not peer-reviewed**. |
| mulberry32 / sfc32 | `github.com/bryc/code` PRNGs.md | Practical source, not a paper. |
| webgl-noise / psrdnoise | GitHub README + arXiv 1204.1461 | MIT; 611 / 335 stars (2026-12-22); requires `highp`; **no benchmark figures** in the README or the abstract. |
| Lagae et al. survey 2010 | Read the PDF (author's copy, scribblethink.org) | Confirmed the quotes about speed (explicitly labelled a "subjective comparison") and solid noise vs. parametrization. |
| O'Neil GPU Gems 2 ch.16 | NVIDIA developer page | Confirmed 60 operations/vertex, SM 2.0; no FPS for the GPU version. |
| Bruneton & Neyret | Page `ebruneton.github.io/precomputed_atmospheric_scattering` | Confirmed a WebGL2 version exists; the license and LUT size are **not verified**. |
| Hillaire 2020 | Crossref + S2 | Metadata matches; content/benchmark **not verified** (PDF too large to fetch). |
| Ringermacher & Mead 2009 | MNRAS page (OUP) | Confirmed the formula, the roles of A/B/N, 21 galaxies. |
| Oklab | Ottosson's original article + W3C CSS Color 4 (CR Draft) | Confirmed the RMS figures (self-published by the author) and `oklab()/oklch()` in the spec. Not peer-reviewed. |
| Okabe–Ito | `jfly.uni-koeln.de/color/` | Confirmed the authors, dates and colour names. The full RGB values are in an image → **not verified**; Wong 2011 is paywalled. |
| Linguist colours | `languages.yml` (raw GitHub) | `color` is an optional field; saw JavaScript `#f1e05a`, Java `#b07219`, C `#555555`, C++ `#f34b7d`, Go `#00ADD8`. Python/TypeScript/Rust are outside the part that was read. |
| Cleveland & McGill 1984; Stevens 1957; Flannery 1971 | Crossref (metadata) + secondary sources for the content | Metadata matches. The ordering of perceptual tasks, Stevens' exponent for area, Flannery's exponent 0.57: **secondary sources only**, full text not read. |
| CORE rank | `portal.core.edu.au/conf-ranks`, source ICORE2026 | SIGGRAPH A*, SIGGRAPH Asia A*, CHI A*, OOPSLA A, SC A, IEEE VIS A. Eurographics / EGSR: no record found → "Not verified". |
| TOG ↔ SIGGRAPH link (Perlin 2002, Cook 2005, Lagae 2009) | Crossref only records the container "ACM Transactions on Graphics" | That these are SIGGRAPH proceedings issues was **not independently verified** in this session; CORE A* is recorded under that assumption. |
| TypeScript port of `pcg3d` | Ran Node: 200 000 random inputs compared against a BigInt reference (arithmetic mod 2³² exactly as in the paper's code) | 100% match. The golden vectors in §5 were generated from this port, **not** from the authors' reference. |
| three.js / R3F support WebGL2 by default, `highp` in the ES 3.00 fragment shader | Not checked | **Not verified** — must be checked when building the renderer. |

---

## 4. Recommended methods + repo mapping

Tier S/A only. Order = the order in which they should be done.

### R1 — A single hash function `pcg3d` for both TS and GLSL (Score 90, S)

**Problem.** Need deterministic randomness by `(repoId, channel)`, identical on every machine. `sin`-based hashes do not guarantee that (precision is undefined by the spec).

**Evidence.** Jarzynski & Olano 2020: `pcg3d` is on the quality/speed Pareto frontier; GLSL ES 3.00: `highp uint` is exactly 32 bits, wraps on overflow; float `+ − ×` operations are "correctly rounded".

**Planned location.**
- `packages/galaxy-engine/generators/seed.ts`: `pcg3d(x, y, z)`, `seedFromRepoId(id)`, `rand01(seed, channel)`.
- `packages/galaxy-engine/shaders/lib/hash.glsl`: `uvec3 pcg3d(uvec3 v)`, `float u01(uint x)`.
- `packages/galaxy-schema/`: type `Seed = readonly [lo: number, hi: number]` (two u32).

**Implementation steps.**
1. GLSL (WebGL2 / `#version 300 es`), exactly as in the paper:
   ```glsl
   uvec3 pcg3d(uvec3 v) {
     v = v * 1664525u + 1013904223u;
     v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
     v ^= v >> 16u;
     v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
     return v;
   }
   float u01(uint x) { return float(x >> 8u) * (1.0 / 16777216.0); } // 24 bits: exactly representable in float32
   ```
2. TypeScript: the same algorithm with `Math.imul` and `>>> 0` (checked against the BigInt reference, see §3).
3. `seedFromRepoId(id)`: `lo = id >>> 0`, `hi = Math.floor(id / 2**32)` — GitHub repo IDs are integers that can exceed 2³², so they must not be cast straight to u32. `rand(seed, channel) = pcg3d(lo, hi, channel)`; each parameter (planet type, number of moons, axial tilt, noise offset…) uses a fixed `channel` declared in an `enum` — **never renumber** a channel that has been released.
4. Every **discrete** decision (planet type, ring or no ring, number of moons, palette) is computed on the CPU with integers and then passed down to the shader via an instanced attribute. The shader only does the continuous part (noise), where ULP-level float differences are not visible.
5. Record `GENERATOR_VERSION` in the schema; changing the algorithm = bumping the version (otherwise "the same repo always looks the same" will break silently).

**Expected benefit.** Bit-exact across browsers/GPUs for every discrete parameter (derived from the spec, needs golden tests to confirm). One algorithm instead of two (JS PRNG + GLSL hash) — *Estimated impact*: less code and fewer places to diverge.

**Risks / trade-offs.** Requires WebGL2 (`uint`, bitwise) — WebGL1 does not have them; drivers may deviate from the spec (must be tested for real). `pcg3d` is not a CSPRNG (not needed). If a long CPU-side stream is needed later, add xoshiro128\*\* seeded with the output of `pcg3d` (tier A, not needed for the MVP yet).

**Test.** See §5.1.

### R2 — 3D simplex noise (textureless) + fBm, sampled on the object-space sphere (Score 85 / 84, A)

**Problem.** A planet surface that is seamless, cheap and deterministic.

**Evidence.** McEwan et al. 2012 (no texture/LUT, runs on WebGL); Lagae et al. 2010 (solid noise: simple, low memory; parametrization cannot hide seams); Musgrave et al. 1989 / Perlin 1985 (fBm).

**Planned location.**
- `packages/galaxy-engine/shaders/lib/snoise3.glsl` (copied from `stegu/webgl-noise`, MIT, keep the license header).
- `packages/galaxy-engine/shaders/lib/fbm.glsl`: `float fbm(vec3 p, int octaves)`.
- `packages/galaxy-engine/shaders/planet.frag.glsl`: `surfaceColor()`.
- `packages/galaxy-engine/generators/planet.ts`: `planetParams(seed)` → `{ noiseOffset: vec3, frequency, octaves, type, … }`.

**Implementation steps.**
1. In `planet.vert.glsl` pass `vObjPos = normalize(position)` (position on the unit sphere). The fragment shader calls `fbm(vObjPos * freq + noiseOffset, octaves)`. Because it is a continuous 3D function there is no seam and no UVs are needed.
2. `noiseOffset` = 3 `u01` values from `pcg3d(seed, CH_NOISE)` multiplied by a small constant (for example ≤ 64) to preserve float precision — the specific value needs experimentation.
3. `precision highp float;` is mandatory (webgl-noise README).
4. Octaves by LOD, passed via an instanced attribute or a uniform per LOD group: far = 0 octaves (flat colour + rim only), mid = 2, near = 4–5. The distance thresholds are parameters that need tuning.
5. Colour: `mix` between the planet's 2–3 palette colours (taken from R5) by the fBm value; "dead planet" (archived) = reduced chroma + no emissive.
6. Normal: the MVP uses the spherical normal (no bump). If bump is needed, switch to `psrdnoise3` (which has an analytic derivative) instead of finite differences.

**Expected benefit.** *Estimated impact*: fragment cost scales with the number of pixels the planets cover × the number of octaves, not with the number of planets; with the LOD in step 4 most of the 1000 planets run the shader almost for free. No measurements yet — must be benchmarked (§5.2).

**Risks / trade-offs.** The webgl-noise 3D simplex uses a float `mod 289` permutation → the pattern repeats with period 289 and depends on `highp`; on old mobile GPUs it may be wrong. Fallback option (tier A): Perlin 2002-style gradient noise with a lattice hash using integer `pcg3d` — more strictly deterministic, in exchange for 8 hashes/sample. No domain warping / Worley / Gabor in the MVP (tier B–C).

### R3 — Fresnel rim + wrapped diffuse instead of physical scattering (Score 85, A)

**Problem.** Need a good-looking "atmosphere" for small planets at near-zero cost.

**Evidence.** Schlick 1994's Fresnel approximation (the `(1 − cosθ)^5` form); cost comparison with O'Neil (60 operations/vertex), Bruneton/Hillaire (LUT per parameter set). Honest note: no paper measures the perceived quality of rim glow versus scattering for stylized planets — this is an engineering decision, not a scientific result.

**Planned location.** `packages/galaxy-engine/shaders/atmosphere.frag.glsl` (shell), `shaders/planet.frag.glsl` (`lighting()`), `renderers/PlanetInstances.tsx`.

**Implementation steps.**
1. Shell: sphere scaled ~1.05–1.15, `side: BackSide`, additive blending, `depthWrite: false`. `alpha = pow(1.0 - abs(dot(N, V)), p) * intensity`, colour = the atmosphere colour from the seed.
2. Additionally multiply by `smoothstep(-0.2, 0.3, dot(N, L))` so the rim is only lit on the side facing the star.
3. Surface: `diffuse = clamp((dot(N,L) + w) / (1.0 + w), 0, 1)` (wrap `w` ≈ 0.2–0.4, tuned by eye).
4. LOD: far does not draw the shell.

**Expected benefit.** *Estimated impact*: +1 instanced draw call for all near/mid shells, a few operations/fragment.

**Risks.** Not physically correct (no red sunset, no aerial perspective). Additive blending + many overlapping shells cause overdraw → limit shells to the near/mid LODs.

### R4 — Log-spiral arm + exponential radius, position depends only on the repo (Score 82, A); Vogel spiral for the core/fallback (82, A)

**Problem.** The galaxy must look like a spiral galaxy, planets must not overlap, and **adding a new repo must not shift the existing planets**.

**Evidence.** Freeman 1970 (exponential disc); the log-spiral is the standard arm model (Ringermacher & Mead use it as a baseline); Vogel 1979 (even distribution by the golden angle). No peer-reviewed graphics paper benchmarks "procedural galaxy for data viz" — the evidence here is the astronomical model + simplicity.

**Planned location.** `packages/galaxy-engine/generators/galaxy.ts`: `planetPosition(seed, galaxyParams)`, `starfield(galaxySeed, n)`; `packages/galaxy-engine/algorithms/layout.ts`: `resolveOverlaps()`.

**Implementation steps.**
1. Galaxy parameters (number of arms 2–4, pitch `b`, radius) are generated from the **user ID** via `pcg3d`.
2. Each planet: `arm = hash % nArms`; `t = u01(hash)` → `r` from a truncated exponential distribution (inverse CDF); `θ = ln(r/a)/b + arm·2π/nArms + Gaussian jitter`; `y` = small jitter based on the disc thickness. All taken from `pcg3d(repoSeed, CH_POS_*)` → the position is a pure function of `(repoId, userId)`.
3. Overlap avoidance: sort by ascending `repoId` (older repos first), iterate sequentially; any planet that collides is retried with `attempt + 1` as an extra hash input (at most k times). Because older repos are placed first, adding a new repo does not push older repos. N ≤ ~1000, so a uniform grid or O(N²) is enough; Bridson is not needed.
4. Background starfield: `THREE.Points`, positions from `pcg3d(galaxySeed, i, CH_STAR)`; 70–80% along the arms, the rest an even halo. Core/bulge or users with < ~8 repos: use Vogel `θ_i = i·2.39996 rad`, `r = c·√i`.
5. No density wave-style orbit animation in the MVP; only rotate the whole galaxy as a rigid body.

**Expected benefit.** A layout that is stable over time (a design property, checked by the test in §5.1). *Estimated impact*: O(N) position generation, < 1 ms for 1000 planets on the CPU — not measured.

**Risks.** A repo being deleted/made private changes the overlap-avoidance result for the repos that come after it. The position is random, so it **encodes no data** (wasting the position channel — the most accurate channel according to Cleveland–McGill); if desired, map `created_at` → radius (invariant over time) instead of `u01`.

### R5 — Mapping: log size + global language colour table normalised in OKLCH + Okabe–Ito colour-blind mode (Score 80 / 80 / 84, A)

**Problem.** Size and colour must be readable, perceptually fair, usable by colour-blind people, and still deterministic (same language = same colour in every galaxy).

**Evidence.** Cleveland & McGill 1984 / Heer & Bostock 2010 (area and volume are less accurate than position/length); Stevens 1957 (power law); Okabe & Ito 2008, Wong 2011 (CVD-safe palette); Ottosson 2020 + CSS Color 4 (OKLCH); Linguist `languages.yml`.

**Planned location.** `packages/galaxy-engine/generators/mapping.ts`: `planetRadius(stars)`, `planetEmissive(stars)`, `languageColor(lang, mode)`; `packages/galaxy-schema/language-colors.json` (pre-generated table, committed to the repo); the table generation script in `packages/galaxy-schema/scripts/`.

**Implementation steps.**
1. Size: keep the spec formula `R = Rmin + k·log10(1 + stars)`, clamp to `Rmax`. Add a legend with 3–4 marks (1, 100, 10k, 100k★) and always show the exact star count on hover/focus.
2. Brightness: `emissive = e0 + e1·log10(1+stars)`, clamped. This is a redundant encoding with size (same variable) — acceptable, but do not use brightness for a *different* variable, because luminance is the least accurate channel and will be distorted by bloom/tone mapping.
3. Default colour: at build time, take `color` from Linguist → convert to OKLCH → **keep the hue**, clamp `L` and `C` into a fixed range for a dark background (the specific range needs tuning + a contrast check). Languages with no `color`: hue = `u01(hash(name))·360`. The result is a static global table → deterministic.
4. Colour-blind mode (toggle): the 7 most common languages (a fixed list in the schema) → the 7 Okabe–Ito colours; the rest → neutral grey. Take the hex values from the table in Wong 2011 and re-check them before committing (not verified in this session).
5. Never let colour be the only channel: the language name is always present in the tooltip/HUD/legend.
6. Reserve lightness for data (stars/archived) and hue for language — the two channels do not step on each other.

**Expected benefit.** *Estimated impact*: a star range of 0 → 10⁵⁺ displayable in one scene; consistent colours across galaxies; a usable path for people with CVD.

**Risks / trade-offs.** Log size does not allow ratio comparisons ("twice the stars" does not look twice as big). With hundreds of languages no palette can distinguish them all — the Linguist hue only guarantees *familiar recognition*, not *discrimination*. Oklab is not peer-reviewed (offset by being a W3C standard). Normalising L/C shifts the colours away from the original GitHub colours.

### Not recommended (tier B/C)

`fract(sin())` hash, mulberry32, sfc32, original 64-bit PCG, Philox (P1); cube-sphere UV noise, domain warping, wavelet, Gabor, Worley for the MVP (P2); O'Neil, Bruneton–Neyret, Hillaire, Nishita (P3); density-wave animation, Bridson, Ringermacher–Mead for the MVP (P4); power-law/Flannery radius, automatically generated palettes (P5).

---

## 5. Benchmark / test plan

### 5.1 Determinism (golden tests)

| Test | How | Passes when |
|---|---|---|
| Unit (Vitest, `generators/seed.test.ts`) | Compare `pcg3d` with golden vectors: `pcg3d(0,0,0) = [2611992518, 2833812075, 1058359340]`, `pcg3d(1,2,3) = [4204755366, 1223881804, 1500469937]` (generated from the TS port checked against the BigInt reference) | Exactly equal |
| Property | 10⁵ random inputs: `Math.imul` port == BigInt reference | 0 mismatches |
| CPU ↔ GPU | A test shader renders `pcg3d(uvec3(gl_FragCoord.xy, k))` to an `RGBA8`/`R32UI` target, `readPixels`, compare with TS | Exactly equal, bit for bit |
| Cross-browser / GPU | Playwright on Chromium, Firefox, WebKit + at least 1 real Android and 1 real iOS device (GPU: Apple, Adreno/Mali, Intel, NVIDIA/AMD). Run the CPU↔GPU test above | Exactly equal for the hash; for planet images (float noise) use a threshold: maximum per-channel difference ≤ 2/255 — a proposed threshold, needs calibration |
| Parameter snapshot | `planetParams(seedFromRepoId(id))` for ~50 fixed repo IDs (including IDs > 2³²) → JSON snapshot committed to the repo | Unchanged unless `GENERATOR_VERSION` is bumped |
| Layout stability | Generate the layout for N repos, add 1 repo with a larger ID, regenerate | The positions of the N existing repos do not change |
| Statistical quality (optional) | Export the stream `pcg3d(seed, i, ch)` → PractRand/TestU01 SmallCrush run locally | No failures at the sample size actually used (≪ 2³² values) |

### 5.2 Shader cost

Baseline and variants, measured on the same scene of 1000 instanced planets, 1080p, DPR 1 and 2:

| Variant | Description |
|---|---|
| Baseline | Flat-colour planets, no noise, no atmosphere |
| A | + 3D simplex fBm, 5 octaves for every planet (worst case) |
| B | A + LOD octaves (0/2/5) |
| C | B + atmosphere shell (near/mid) |
| D | B but with gradient noise + `pcg3d` lattice hash (the determinism fallback option) |

Metric: frame time P50/P95/P99 (ms) via `EXT_disjoint_timer_query_webgl2` when available, otherwise `performance.now()` around `renderer.render` + rAF delta; number of draw calls and triangles (`renderer.info`); estimated GPU memory. Devices: 1 iGPU laptop, 1 dGPU desktop, 1 mid-range mobile. Target: P95 ≤ 16.6 ms at variant C. Add 1 "planet fills the screen" measurement (zoomed in close) because that is the fragment worst case.

### 5.3 Perceptual checks

- CVD: run the colour table through a deuteranopia/protanopia/tritanopia simulator; compute the smallest ΔE (OKLab) between every pair in the colour-blind mode palette. The proposed threshold needs calibration by eye.
- Contrast: each language colour against the background (WCAG contrast for labels/legend).
- Size: check `Rmax/Rmin` and that a 0★ planet is still clickable (minimum hit target).
- Small user test (5 people): "which repo has more stars?" on 10 pairs — record the correct rate; if it is low for close pairs, that is the expected limit of log + 3D, compensated for with labels.

---

## 6. References

Citations retrieved on 2026-12-22. "S2 —" = Semantic Scholar returned no result (Not verified). Benchmarks are recorded only when they could be read from the source.

| # | Title | Authors | Year | Venue | CORE | Citations | DOI | URL | Official GitHub / code | Benchmark | Key contribution |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Hash Functions for GPU Rendering | M. Jarzynski, M. Olano | 2020 | JCGT 9(3), 21–38 | N/A | S2: 13 | N/A | https://jcgt.org/published/0009/03/02/ | Supplement + Shadertoy (link in the paper; not opened) | TestU01 BigCrush (160 tests) + GPU time on GTX 1080 | Quality/speed Pareto frontier; `pcg3d`, `pcg4d` |
| 2 | Scrambled Linear Pseudorandom Number Generators | D. Blackman, S. Vigna | 2021 | ACM TOMS 47(4) | N/A | S2: 191 · CR: 106 | 10.1145/3460772 | https://prng.di.unimi.it/ · arXiv:1805.01407 | C code on the authors' page | ns/64 bit table + tests on the authors' page | The xoshiro/xoroshiro family |
| 3 | Fast splittable pseudorandom number generators | G. L. Steele Jr., D. Lea, C. H. Flood | 2014 | OOPSLA '14 | A | S2 — · CR: 31 | 10.1145/2660193.2660195 | https://doi.org/10.1145/2660193.2660195 | Not verified | Not verified | SplitMix |
| 4 | TestU01: A C library for empirical testing of random number generators | P. L'Ecuyer, R. Simard | 2007 | ACM TOMS 33(4) | N/A | S2: 1137 · CR: 794 | 10.1145/1268776.1268777 | https://doi.org/10.1145/1268776.1268777 | Not verified | — | The SmallCrush/Crush/BigCrush test suites |
| 5 | Parallel random numbers: as easy as 1, 2, 3 | J. K. Salmon, M. A. Moraes, R. O. Dror, D. E. Shaw | 2011 | SC '11 | A | S2: 370 · CR: 174 | 10.1145/2063384.2063405 | https://doi.org/10.1145/2063384.2063405 | Not verified | Not verified | Counter-based RNG (Philox, Threefry) |
| 6 | PCG: A Family of Simple Fast Space-Efficient Statistically Good Algorithms for Random Number Generation | M. E. O'Neill | 2014 | Tech report HMC-CS-2014-0905 (not peer-reviewed) | N/A | Not verified | N/A | https://www.pcg-random.org/paper.html | Not verified | Not verified | The PCG family |
| 7 | An image synthesizer | K. Perlin | 1985 | ACM SIGGRAPH Computer Graphics 19(3) (SIGGRAPH '85) | A* | S2 — · CR: 1346 | 10.1145/325165.325247 | https://doi.org/10.1145/325165.325247 | N/A | N/A | Perlin noise, solid texturing |
| 8 | Improving noise | K. Perlin | 2002 | ACM TOG (SIGGRAPH 2002 — see §3) | A* | S2 — · CR: 279 | 10.1145/566654.566636 | https://doi.org/10.1145/566654.566636 | Not verified | N/A | Quintic fade, fixed gradient set |
| 9 | A cellular texture basis function | S. Worley | 1996 | SIGGRAPH '96 | A* | S2: 396 · CR: 203 | 10.1145/237170.237267 | https://doi.org/10.1145/237170.237267 | N/A | Not verified | Cellular noise |
| 10 | Efficient Computational Noise in GLSL | I. McEwan, D. Sheets, M. Richardson, S. Gustavson | 2012 | Journal of Graphics Tools 16(2) | N/A | S2: 14 · CR: 7 | 10.1080/2151237X.2012.649621 | https://arxiv.org/abs/1204.1461 | https://github.com/stegu/webgl-noise (MIT) | No figures in the abstract/README | Textureless simplex/classic noise for GLSL |
| 11 | Tiling Simplex Noise and Flow Noise in Two and Three Dimensions | S. Gustavson, I. McEwan | 2022 | JCGT 11(1) | N/A | Not verified | N/A | https://jcgt.org/published/0011/01/02/ | https://github.com/stegu/psrdnoise (MIT) | Not verified | Tiling simplex + analytic derivative + flow |
| 12 | A Survey of Procedural Noise Functions | A. Lagae, S. Lefebvre, R. Cook, T. DeRose, G. Drettakis, D. S. Ebert, J. P. Lewis, K. Perlin, M. Zwicker | 2010 | Computer Graphics Forum 29(8) | Not verified | S2: 234 · CR: 180 | 10.1111/j.1467-8659.2010.01827.x | https://doi.org/10.1111/j.1467-8659.2010.01827.x | N/A | Qualitative comparison (Table 1; speed labelled "subjective") | Classification + comparison of noise functions |
| 13 | Procedural noise using sparse Gabor convolution | A. Lagae, S. Lefebvre, G. Drettakis, P. Dutré | 2009 | ACM TOG (SIGGRAPH 2009 — see §3) | A* | S2 — · CR: 111 | 10.1145/1531326.1531360 | https://doi.org/10.1145/1531326.1531360 | Not verified | Not verified | Gabor noise |
| 14 | Wavelet noise | R. L. Cook, T. DeRose | 2005 | ACM TOG (SIGGRAPH 2005 — see §3) | A* | S2 — · CR: 110 | 10.1145/1073204.1073264 | https://doi.org/10.1145/1073204.1073264 | Not verified | Not verified | Band-limited noise |
| 15 | The synthesis and rendering of eroded fractal terrains | F. K. Musgrave, C. E. Kolb, R. S. Mace | 1989 | ACM SIGGRAPH Computer Graphics 23(3) (SIGGRAPH '89) | A* | S2: 539 · CR: 179 | 10.1145/74334.74337 | https://doi.org/10.1145/74334.74337 | N/A | N/A | fBm / multifractal terrain |
| 16 | Display of the earth taking into account atmospheric scattering | T. Nishita, T. Sirai, K. Tadamura, E. Nakamae | 1993 | SIGGRAPH '93 | A* | S2: 220 · CR: 93 | 10.1145/166117.166140 | https://doi.org/10.1145/166117.166140 | N/A | N/A | Rayleigh/Mie scattering model for planets |
| 17 | Accurate Atmospheric Scattering (GPU Gems 2, ch. 16) | S. O'Neil | 2005 | Book, Addison-Wesley/NVIDIA | N/A | Not verified | N/A | https://developer.nvidia.com/gpugems/gpugems2/part-ii-shading-lighting-and-shadows/chapter-16-accurate-atmospheric-scattering | Not verified | ~60 operations/vertex; no FPS for the GPU version | Scattering in the shader without a LUT |
| 18 | Precomputed Atmospheric Scattering | E. Bruneton, F. Neyret | 2008 | Computer Graphics Forum 27(4) | Not verified | S2 — · CR: 71 | 10.1111/j.1467-8659.2008.01245.x | https://ebruneton.github.io/precomputed_atmospheric_scattering/ | https://github.com/ebruneton/precomputed_atmospheric_scattering (license not verified) | Not verified | 4D LUT for multiple scattering |
| 19 | A Scalable and Production Ready Sky and Atmosphere Rendering Technique | S. Hillaire | 2020 | Computer Graphics Forum 39(4) | Not verified | S2: 22 · CR: 16 | 10.1111/cgf.14050 | https://doi.org/10.1111/cgf.14050 | Not verified | Not verified | Cheap LUTs, dynamic parameters |
| 20 | An Inexpensive BRDF Model for Physically-based Rendering | C. Schlick | 1994 | Computer Graphics Forum 13(3) | Not verified | S2: 674 · CR: 357 | 10.1111/1467-8659.1330233 | https://doi.org/10.1111/1467-8659.1330233 | N/A | Not verified | Fresnel approximation |
| 21 | On the Spiral Structure of Disk Galaxies | C. C. Lin, F. H. Shu | 1964 | The Astrophysical Journal 140 | N/A | S2: 908 · CR: 986 | 10.1086/147955 | https://doi.org/10.1086/147955 | N/A | N/A | Density wave theory |
| 22 | On the Disks of Spiral and S0 Galaxies | K. C. Freeman | 1970 | The Astrophysical Journal 160 | N/A | S2: 1701 · CR: 1784 | 10.1086/150474 | https://doi.org/10.1086/150474 | N/A | N/A | Exponential disc |
| 23 | A new formula describing the scaffold structure of spiral galaxies | H. I. Ringermacher, L. R. Mead | 2009 | MNRAS 397(1), 164–171 | N/A | S2: 32 · CR: 32 | 10.1111/j.1365-2966.2009.14950.x | https://academic.oup.com/mnras/article/397/1/164/996750 | N/A | Compared with 21 galaxies | Spiral formula with a bar |
| 24 | A better way to construct the sunflower head | H. Vogel | 1979 | Mathematical Biosciences 44(3–4) | N/A | S2: 391 · CR: 325 | 10.1016/0025-5564(79)90080-4 | https://doi.org/10.1016/0025-5564(79)90080-4 | N/A | N/A | Golden-angle spiral |
| 25 | Fast Poisson disk sampling in arbitrary dimensions | R. Bridson | 2007 | ACM SIGGRAPH 2007 sketches | A* (sketch) | S2: 747 · CR: 416 | 10.1145/1278780.1278807 | https://doi.org/10.1145/1278780.1278807 | Not verified | Not verified | O(N) Poisson disk |
| 26 | Graphical Perception: Theory, Experimentation, and Application to the Development of Graphical Methods | W. S. Cleveland, R. McGill | 1984 | JASA 79(387) | N/A | S2: 2052 · CR: 1281 | 10.1080/01621459.1984.10478080 | https://doi.org/10.1080/01621459.1984.10478080 | N/A | User experiments (details not read) | Ranking of elementary perceptual tasks |
| 27 | On the psychophysical law | S. S. Stevens | 1957 | Psychological Review 64(3) | N/A | S2: 3593 · CR: 2647 | 10.1037/h0046162 | https://doi.org/10.1037/h0046162 | N/A | Not verified | Power law |
| 28 | The relative effectiveness of some common graduated point symbols in the presentation of quantitative data | J. J. Flannery | 1971 | Canadian Cartographer (Cartographica) 8(2) | N/A | S2: 128 · CR: 79 | 10.3138/J647-1776-745H-3667 | https://doi.org/10.3138/J647-1776-745H-3667 | N/A | Not verified | Apparent-magnitude scaling |
| 29 | ColorBrewer.org: An Online Tool for Selecting Colour Schemes for Maps | M. Harrower, C. A. Brewer | 2003 | The Cartographic Journal 40(1) | N/A | S2: 1375 · CR: 920 | 10.1179/000870403235002042 | https://colorbrewer2.org/ (not opened) | Not verified | N/A | Qualitative/sequential/diverging schemes |
| 30 | Color Universal Design (CUD) — How to make figures and presentations that are friendly to colorblind people | M. Okabe, K. Ito | 2002 (revised 2008) | Authors' website | N/A | N/A | N/A | https://jfly.uni-koeln.de/color/ | N/A | N/A | 8-colour CVD-safe palette |
| 31 | Points of view: Color blindness | B. Wong | 2011 | Nature Methods 8(6) | N/A | S2: 311 · CR: 357 | 10.1038/nmeth.1618 | https://doi.org/10.1038/nmeth.1618 | N/A | N/A | Popularised the Okabe–Ito palette |
| 32 | Crowdsourcing graphical perception: using Mechanical Turk to assess visualization design | J. Heer, M. Bostock | 2010 | CHI '10 | A* | S2: 968 · CR: 589 | 10.1145/1753326.1753357 | https://idl.uw.edu/papers/crowdsourcing-graphical-perception | N/A | Replication on MTurk (figures not read) | Re-confirmed graphical perception |
| 33 | Choosing effective colours for data visualization | C. G. Healey | 1996 | IEEE Visualization '96 | A (IEEE VIS) | S2: 356 · CR: 130 | 10.1109/VISUAL.1996.568118 | https://doi.org/10.1109/VISUAL.1996.568118 | N/A | Not verified | Choosing rapidly distinguishable colours |
| 34 | Colour displays for categorical images | C. Glasbey, G. van der Heijden, V. F. K. Toh, A. Gray | 2007 | Color Research & Application 32(4) | N/A | S2: 43 · CR: 42 | 10.1002/col.20327 | https://doi.org/10.1002/col.20327 | N/A | Not verified | Maximum-distance palette |
| 35 | Colorgorical: Creating discriminable and preferable color palettes for information visualization | C. C. Gramazio, D. H. Laidlaw, K. B. Schloss | 2017 | IEEE TVCG 23(1) | N/A | S2: 167 · CR: 149 | 10.1109/TVCG.2016.2598918 | https://doi.org/10.1109/TVCG.2016.2598918 | Not verified | Not verified | Balancing discriminability / preference |
| 36 | A perceptual color space for image processing (Oklab) | B. Ottosson | 2020 | Blog (not peer-reviewed); standardised in W3C CSS Color 4 | N/A | N/A | N/A | https://bottosson.github.io/posts/oklab/ · https://www.w3.org/TR/css-color-4/ | N/A | Hue RMS 0.49 vs CIELAB 0.69 (self-published) | Oklab / OKLCH |
| 37 | The OpenGL ES Shading Language 3.00 | Khronos Group | 2013–2016 | Specification | N/A | N/A | N/A | https://registry.khronos.org/OpenGL/specs/es/3.0/GLSL_ES_Specification_3.00.pdf | N/A | N/A | `highp uint` 32 bits, wrap; precision of built-ins |

Practical sources (secondary, not used as primary evidence): Inigo Quilez, "Domain warping" (https://iquilezles.org/articles/warp/); `bryc/code` PRNGs.md (https://github.com/bryc/code/blob/master/jshash/PRNGs.md); `github-linguist/linguist` `languages.yml`.
