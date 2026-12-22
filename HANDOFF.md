# HANDOFF

Cập nhật: 2026-12-22

## Trạng thái

- Phase 1 và phần lõi Phase 2 đã ở `origin/main` (CI pass). Đợt hai của Phase 2 (màu, moon, bản đồ 2D) đã dựng xong, **chưa commit**.
- `pnpm test` (27 test), `pnpm typecheck`, `pnpm build` đều pass.
- Đã xem thử trong trình duyệt với dữ liệu demo: moon hiện quanh hành tinh, nút bảng màu mù màu đổi màu cả scene lẫn danh sách, nút 2D map hiện bản đồ SVG có viền cho hành tinh đang chọn.
- **Chưa gọi GitHub thật lần nào.** Chưa thử trên thiết bị mobile thật, Safari hay Firefox. Chưa đo FPS. Nhánh "không có WebGL2" chưa được thử thật (chỉ thử qua nút 2D map).

## Đợt hai thêm gì

- `packages/galaxy-engine/src/color.ts` — `hexToOklab`, `oklabToHex`, `normalizeColor` (kẹp L vào [0,62; 0,85], C tối đa 0,19), `planetColors(planets, mode)`, `OKABE_ITO`. Mã hex Okabe–Ito ghi theo trí nhớ, chưa đối chiếu nguồn gốc.
- `mapping.ts` — `moonCount(forks) = min(8, round(log2(1 + forks)))`; channel `Moon`.
- `scene/GalaxyCanvas.tsx` — `Moons` (InstancedMesh thứ hai, dùng chung shader); `Planets` nhận `colors` và ghi vào attribute sẵn có.
- `components/GalaxyMap2D.tsx`; `GalaxyExplorer` có nút "2D map" và "Colour-blind palette", kiểm WebGL2 khi mount.
- Moon của hai hành tinh cỡ lớn nằm sát nhau có thể chạm nhau; chưa xử lý.

## Phase 2 thêm gì

- `apps/web/lib/galaxy.ts` — `getGalaxy(login, ip)` dùng chung cho API route và trang; `lib/demo-galaxy.ts` trả dữ liệu giả khi không có token và không phải production.
- `apps/web/app/galaxy/[username]/page.tsx` — Server Component; `components/GalaxyExplorer.tsx` — danh sách repo HTML + panel repo đang chọn + canvas `dynamic(..., { ssr: false })`.
- `apps/web/scene/GalaxyCanvas.tsx` — `Planets` (InstancedMesh, raycast ghi đè bằng `raySphere`), `Starfield`, `CameraRig`; `scene/planet-material.ts` — shader.
- `packages/galaxy-engine/src/raySphere.ts`; thêm channel `NoiseX/Y/Z`, `Star`.
- `.claude/launch.json` (không commit) — dev server cổng 3947 cho preview.

## Khác với REPORT.md ở Phase 2

- Không dùng Zustand: state chọn repo là `useState` trong `GalaxyExplorer`.
- Không dùng drei: `OrbitControls` lấy thẳng từ `three/addons`.
- Không auto-rotate nên luôn `frameloop="demand"`; vì vậy chưa cần nút Pause và `PerformanceMonitor`.
- Chưa bật `reversedDepthBuffer`; chỉ dùng near/far động.
- Noise là value noise với lattice hash `pcg3d`, không phải simplex của `stegu/webgl-noise`.
- Ánh sáng là một hướng cố định, không phải từ tâm thiên hà.

## Cấu trúc

- `packages/galaxy-schema` — Zod schema `Galaxy`, `Planet`, `usernameSchema`, `SCHEMA_VERSION`, `GENERATOR_VERSION`.
- `packages/galaxy-engine` — thuần, chỉ phụ thuộc schema: `seed.ts` (`pcg3d`, `seedFromId`, `rand01`, `Channel`), `layout.ts` (`layoutGalaxy`), `mapping.ts` (`planetRadius`).
- `packages/github-sdk` — `client.ts` (`githubGraphql`: timeout 8s, 2 retry full jitter, không retry rate limit), `repositories.ts` (`fetchUserGalaxy`), `cache.ts` (`getOrRevalidate`: XFetch + stale, store được inject).
- `apps/web` — Next.js 16.5: `app/api/galaxy/[username]/route.ts`, `app/api/health/route.ts`, `app/api/_lib/{store,rate-limit,cache-headers}.ts`.

## Khác với REPORT.md

- Không dùng Octokit: một lệnh POST GraphQL bằng `fetch` là đủ.
- Chưa có `Moon`/`Connection` trong schema; `forks` nằm trên `Planet`.
- Chưa có `languages(first:5)`, chỉ `primaryLanguage`.
- Chưa có `planetEmissive`, `languageColor`, lock cold-miss.

## Còn mở

- Xác nhận query GraphQL với token thật (đặc biệt `databaseId`/`name` trong fragment `User`/`Organization`, `ownerAffiliations` trên `repositoryOwner.repositories`).
- Rate limit đang log-only (`rate_limit_would_block`); bật chặn sau khi xem log thật.
- Cache in-memory khi thiếu env Upstash bỏ qua TTL — chỉ dùng cho dev.
- Các điểm mở của research vẫn còn nguyên: xem `docs/research/07-verification.md`.

## Chạy

```
cp apps/web/.env.example apps/web/.env.local   # điền GITHUB_TOKEN
pnpm install && pnpm test && pnpm typecheck && pnpm build
pnpm dev
```

## Bước tiếp theo

1. Commit và đẩy đợt hai của Phase 2.
2. Điền `GITHUB_TOKEN`, mở `/galaxy/<login>` cho một user và một organization, sửa query nếu GitHub báo lỗi.
3. Làm phần còn lại của Phase 2 theo GOAL.md.
