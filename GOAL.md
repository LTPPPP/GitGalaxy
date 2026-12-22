# GOAL

## Mục tiêu tổng thể

GitGalaxy v0.1.0: **nhập GitHub username → sinh thiên hà 3D → khám phá repository → chia sẻ thiên hà.**
Open source (MIT), một developer, 30 ngày, vận hành $0/tháng trên free tier.

KPI cần benchmark (chưa đo): 60 FPS desktop, 1.000+ hành tinh trong một scene, và "cached load < 1s" tách thành LCP, time-to-first-planet, INP, CLS, frame time p50/p95/p99.

Ngoài phạm vi v0.1.0: đăng nhập, leaderboard, AI, multiplayer, Space Adventure, GitHub Universe, Galaxy Comparison.

## Đã xong: Deep Research → implementation plan

- [x] 01–06: sáu báo cáo research trong `docs/research/`
- [x] 07: xác minh chéo độc lập (`docs/research/07-verification.md`)
- [x] Báo cáo tổng hợp `docs/research/REPORT.md`: ranking, TOP 5, target architecture, roadmap

## Đã xong: Phase 1 — Quick Wins (2026-12-22)

- [x] `git init`, pnpm workspace, CI (`.github/workflows/ci.yml`)
- [x] `packages/galaxy-schema`: Zod schema, `SCHEMA_VERSION`, `GENERATOR_VERSION`
- [x] `packages/galaxy-engine`: `pcg3d` + golden test, `layoutGalaxy`, `planetRadius`
- [x] `packages/github-sdk`: GraphQL query, `githubGraphql`, `fetchUserGalaxy`, `getOrRevalidate`
- [x] `apps/web`: `/api/galaxy/[username]` (CDN header, cache, rate limit log-only), `/api/health`
- [ ] Gọi GitHub thật với một token (chưa có token trong môi trường dựng)
- [ ] Deploy Vercel + Upstash, kiểm `x-vercel-cache`

## Đã xong: Phase 2, phần lõi (2026-12-22)

- [x] Trang `/galaxy/[username]`: danh sách repo bằng HTML (`GalaxyExplorer`) + canvas tải lười
- [x] `apps/web/scene/`: một `InstancedMesh` cho mọi hành tinh, starfield, picking ray–sphere, near/far động
- [x] Camera: orbit, fly-to theo van Wijk (`d3-interpolate`), `prefers-reduced-motion` thì cắt cảnh
- [x] Shader hành tinh: value noise hash số nguyên, wrapped diffuse, Fresnel rim, hành tinh chết cho repo archived
- [x] Trang chủ có form nhập username; dữ liệu demo khi dev không có `GITHUB_TOKEN`

## Đã xong: Phase 2, đợt hai (2026-12-22)

- [x] Màu ngôn ngữ chuẩn hoá trong Oklab cho nền tối + bảng màu Okabe–Ito cho người mù màu
- [x] Moon cho forks (thang log, tối đa 8), tĩnh, không bấm được
- [x] `GalaxyMap2D` (SVG): tự dùng khi không có WebGL2, và có nút chuyển

## Đã xong: Phase 3, đợt một (2026-12-22)

- [x] Time Machine tầng 1: thanh trượt + Play/Pause + biểu đồ số repo theo thời gian; chỉ phát lại ngày tạo repo
- [x] Ảnh chia sẻ `/api/og/[username]` (1200×630) + thẻ Open Graph / Twitter trên trang galaxy

## Đã xong: Phase 3, đợt hai (2026-12-22)

- [x] Rate limit chặn thật: 30 lần tải galaxy chưa cache / phút / IP, trả 429 + `Retry-After`
- [x] Property test cho engine (layout, `planetsExistingAt`, `raySphere`, `normalizeColor`)
- [x] Playwright smoke (`pnpm e2e`), chạy trong CI bằng dữ liệu demo
- [x] CI dùng action bản mới (checkout v7, setup-node v7, pnpm/action-setup v6)

## Đã xong: thẻ README (2026-12-22)

- [x] `/api/card/[username]`: ảnh SVG 480×200 vẽ thiên hà, nhúng được vào README
- [x] Trang galaxy có mục "Add this galaxy to a README" với đoạn Markdown để chép

## Đã xong: hoạt động của từng repo (2026-12-22)

- [x] SDK `fetchRepoActivity`: commit trọn đời chia 48 lát thời gian trong một query, release, ngôn ngữ, số liệu tổng; chỉ repo public
- [x] `/api/card/[owner]/[repo]`: thẻ SVG cho README của repo
- [x] `/repo/[owner]/[name]`: trang hoạt động + đoạn Markdown; panel trong galaxy có link "Activity"

## Đã xong: landing page (2026-12-22)

- [x] Trang chủ phong cách vũ trụ: sao nhấp nháy, tinh vân, đĩa thiên hà thật (từ engine) nghiêng và quay, sao băng, chữ hiện dần; tắt hết khi `prefers-reduced-motion`

## Đã xong: thử với GitHub thật (2026-12-22)

- [x] Chạy SDK thật qua `gh api graphql`: galaxy của `ltpppp` (53 repo) và `vercel` (248 repo, 3 trang) parse đúng
- [x] Sửa đếm commit theo thời gian: dùng `history(until)` cộng dồn; 53/53 repo khớp tổng commit

## Đã xong: chi tiết repo và đặc điểm hành tinh (2026-12-22)

- [x] Bấm hành tinh: bảng chi tiết tải theo yêu cầu (commit, contributor, star, fork, watcher, issue, PR, release, kích thước, giấy phép, ngày tạo, lần push cuối, ngôn ngữ, topic, biểu đồ commit)
- [x] Hình ảnh theo dữ liệu: nhiệt độ = lần push cuối, hào quang = star, dải khí = kích thước repo, vành đai = có homepage, tiểu hành tinh = issue mở, moon = fork
- [x] `/api/repo/[owner]/[name]` (JSON); `SCHEMA_VERSION = 2`

## Đã xong: mặt trời và quỹ đạo (2026-12-22)

- [x] Mặt trời ở tâm = tài khoản; bấm vào thì chọn repo README hồ sơ (repo trùng tên tài khoản) nếu có; repo đó không còn là hành tinh
- [x] Mỗi hành tinh đi trên quỹ đạo tròn riêng quanh mặt trời, nghiêng bất kỳ tới thẳng đứng (ngang, xéo, dọc), tốc độ theo tốc độ phát triển của repo (kB mỗi ngày kể từ khi tạo, thang log); hành tinh tự quay; ánh sáng toả từ mặt trời
- [x] Nút "Full screen": ẩn bảng, thiên hà chiếm cả màn hình, "Show panel" hoặc Esc để quay lại
- [x] Đường quỹ đạo; nút "Pause motion"; tự tắt khi hệ thống yêu cầu giảm chuyển động; `GENERATOR_VERSION = 2`

## Nhiệm vụ kế tiếp

Cần người dùng:

- [ ] Đặt `GITHUB_TOKEN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` trên Vercel (bản deploy đang thiếu cả ba) rồi redeploy; sau đó mới gọi được GitHub thật
- [ ] Deploy Vercel + Upstash (thẻ README chỉ dùng được sau bước này); sau đó kiểm thẻ hiện đúng trong một README thật, và `og:image` ra URL tuyệt đối đúng domain và thử rate limit thật
- [ ] Chọn nơi nhận số liệu RUM (Web Vitals + FPS)

Còn lại:

- [ ] Benchmark trên mobile thật
- [ ] Test CPU↔GPU cho hash; lint `no-restricted-imports` cho `three`

Để sau: quỹ đạo, `HeroPlanet` LOD, pan/zoom bản đồ 2D, DPR thích ứng, Time Machine tầng 2 (lịch sử star).

## Quy tắc

- Chỉ triển khai phương pháp S/A tier (>= 80/100). Proven > fashionable. Simple + đo được > phức tạp.
- Thông tin không xác minh được ghi "Chưa xác minh được". Estimate ghi "Estimated impact".
- `galaxy-engine` chỉ phụ thuộc `galaxy-schema`: không `three`, `react`, `fetch`, `Math.random`, `Date.now`.
- Đổi generator hoặc layout phải tăng `GENERATOR_VERSION`.
- Agent phải cập nhật GOAL.md, lessons.md, HANDOFF.md khi trạng thái thay đổi.
