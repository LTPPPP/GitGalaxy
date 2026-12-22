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

## Nhiệm vụ kế tiếp

Còn lại của Phase 2:

- [ ] Gọi GitHub thật với token (vẫn chưa làm)
- [ ] `GalaxyMap2D` (SVG) làm fallback khi không có WebGL
- [ ] Bảng màu ngôn ngữ chuẩn hoá OKLCH + chế độ Okabe–Ito (hiện dùng thẳng màu GitHub trả về)
- [ ] Moon cho forks, quỹ đạo, `HeroPlanet` LOD khi focus
- [ ] Test CPU↔GPU cho hash; Playwright smoke; lint `no-restricted-imports` cho `three`
- [ ] DPR thích ứng (`PerformanceMonitor`) nếu sau này có animation liên tục

Phase 3: OG image, RUM, Time Machine tầng 1, property test, benchmark mobile, bật chặn rate limit, deploy.

## Quy tắc

- Chỉ triển khai phương pháp S/A tier (>= 80/100). Proven > fashionable. Simple + đo được > phức tạp.
- Thông tin không xác minh được ghi "Chưa xác minh được". Estimate ghi "Estimated impact".
- `galaxy-engine` chỉ phụ thuộc `galaxy-schema`: không `three`, `react`, `fetch`, `Math.random`, `Date.now`.
- Đổi generator hoặc layout phải tăng `GENERATOR_VERSION`.
- Agent phải cập nhật GOAL.md, lessons.md, HANDOFF.md khi trạng thái thay đổi.
