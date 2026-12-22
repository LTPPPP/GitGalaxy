# HANDOFF

Cập nhật: 2026-12-22

## Trạng thái

- `origin/main` ở `781cb71` (chi tiết repo, đặc điểm hành tinh, mặt trời, quỹ đạo, sửa timeout e2e). `d67b27f` đỏ trên CI vì lần biên dịch trang đầu tiên vượt 5 giây trước khi redirect. **Chưa commit:** quỹ đạo nghiêng đủ hướng và chế độ toàn màn hình.
- Ở local: `pnpm test` (35 test), `pnpm typecheck`, `pnpm build` pass (38 unit test); e2e 2/3 pass ở local, xem mục "Mặt trời và quỹ đạo".
- Bản deploy `https://gitgalaxy-five.vercel.app` **đã chạy với dữ liệu thật** (người dùng gửi ảnh `/galaxy/ltpppp`: 53 repo). Tôi chưa tự kiểm lại `/api/health` sau đó, nên chưa biết Upstash đã nối chưa.
- SDK mới đã chạy với GitHub thật qua `gh`: galaxy `ltpppp` 2,5 giây, `vercel` 6,8 giây, `microsoft` (1000 repo, 10 trang) 28 giây; chi tiết `Brainify`, `LTPPPP`, `vercel/next.js` đúng (contributor 3, 1, 4210).

## Chi tiết repo và đặc điểm hành tinh

- `Planet` thêm `sizeKb`, `openIssues`, `hasHomepage`; `RepoActivity` thêm `description`, `homepage`, `license`, `topics`, `sizeKb`, `watchers`, `openIssues`, `openPullRequests`, `mergedPullRequests`, `contributors`.
- `packages/galaxy-engine/src/mapping.ts` — `planetHeat`, `planetAura`, `planetGas`, `asteroidCount` (hàm thuần, có test).
- `scene/planet-material.ts` — shader thêm `aHeat`, `aGas`; `createAuraMaterial`.
- `scene/GalaxyCanvas.tsx` — `Satellites` (dùng cho moon và tiểu hành tinh), `Auras`, `Rings`; tất cả là InstancedMesh và theo Time Machine.
- `components/RepoDetails.tsx` — gọi `/api/repo/<owner>/<name>` khi chọn một hành tinh.
- Giới hạn: vành đai gắn với homepage chứ không phải release (đếm release cho mọi repo quá đắt); tài khoản 1000 repo tải lần đầu mất khoảng 30 giây; vành đai và tiểu hành tinh của hành tinh rất lớn có thể chạm hành tinh bên cạnh; chưa đo FPS với các lớp mới.

## Mặt trời và quỹ đạo

- `packages/galaxy-engine/src/layout.ts` — `SUN_RADIUS`, `galaxyRadius`, `splitSun`, `orbitsOf`, `orbitPositions` (hàm thuần, có test). Layout chừa 4 ô trong cùng của xoắn ốc cho mặt trời.
- `scene/GalaxyCanvas.tsx` — `Motion` (đồng hồ), `useFollow` (instance đi theo hành tinh), `Sun`, `Orbits`. Quỹ đạo dừng khi đang chọn một hành tinh để camera bay tới mục tiêu đứng yên.
- Quỹ đạo nghiêng tới 90 độ theo cả hai chiều nên thiên hà đang chạy là một khối cầu, không còn là đĩa. `GalaxyExplorer` có chế độ `immersive` (nút "Full screen"); iPhone Safari không có fullscreen cho trang, ở đó chỉ ẩn bảng.
- Tốc độ quỹ đạo = `planetPace` (kB mỗi ngày tuổi của repo); query galaxy không có số commit nên chưa dùng commit mỗi ngày.
- Ảnh tĩnh (thẻ SVG, ảnh chia sẻ, bản đồ 2D, landing) vẽ thiên hà ở thời điểm 0 và có chấm mặt trời.
- Giới hạn: hành tinh ở quỹ đạo kề nhau đi xuyên qua nhau trong thiên hà đông; trên 300 hành tinh chỉ vẽ 12 vòng dẫn phẳng; chưa đo FPS; khi có chuyển động canvas vẽ liên tục (tốn pin hơn).
- Ở local, e2e test 2 fail vì dev server (không phải do tôi khởi động) còn cache galaxy `demo` cũ; với username chưa cache (`sunny`) thẻ có đúng 300 hình tròn. CI chạy server mới nên không gặp.

## Landing page

- `apps/web/app/page.tsx` + `app/landing.css`. Không thêm dependency; toàn bộ animation là CSS. Đĩa thiên hà là `layoutGalaxy(demoGalaxy(...))` vẽ bằng SVG.
- Chưa thử trên Safari, Firefox hay điện thoại thật.

## Hoạt động của repo

- `packages/galaxy-schema` — `repoNameSchema`, `repoActivitySchema`.
- `packages/github-sdk/src/repo-activity.ts` — hai lần gọi GitHub: metadata, rồi 48 alias `history(since, until)`. Repo private hoặc không tồn tại trả `null`.
- `apps/web/lib/galaxy.ts` — `viaGithub` (token, rate limit, khoá khi GitHub hết quota) dùng chung cho galaxy và repo; `getRepoActivity`.
- `apps/web/lib/repo-card.ts` — `repoCardSvg`; dùng cho cả route thẻ lẫn trang.
- Giới hạn đã biết: chỉ đếm commit trên nhánh mặc định; không có lịch sử star; tối đa 100 mốc release; repo cực lớn (kiểu `torvalds/linux`) có thể quá 8 giây và trả 503 — chưa thử.

## Thẻ README

- `app/api/card/[username]/route.ts` — SVG dựng bằng chuỗi, cùng layout và màu với scene; `Cache-Control` 1 giờ; có CSP để SVG mở trực tiếp không chạy được script.
- `GalaxyExplorer` nhận `origin` (lấy từ header `host` ở trang) và hiện đoạn Markdown `[![...](<origin>/api/card/<login>)](<origin>/galaxy/<login>)`.
- Thẻ hiện thiên hà của **một tài khoản** (user hoặc organization), không phải của riêng một repo.

## Phase 3 đợt hai thêm gì

- `lib/rate-limit.ts` — `TooManyRequestsError`; `loadGalaxy` ném nó khi quá giới hạn. Chỉ tính trên cache miss, nên galaxy đã cache vẫn mở được. API trả 429, trang hiện thông báo riêng, `/api/og` trả 503.
- `engine.test.ts` — property test với dữ liệu ngẫu nhiên từ seed cố định.
- `playwright.config.ts`, `e2e/smoke.e2e.ts` — dev server cổng 3948, không cần token.
- `.specify/` (GitHub Spec Kit) do người dùng thêm, chưa commit; không đụng vào khi chưa được yêu cầu.

## Phase 3 đợt một thêm gì

- `layout.ts` — `planetsExistingAt(order, time)`: tìm nhị phân số hành tinh đã tồn tại.
- `components/TimeMachine.tsx` — thanh trượt theo ngày, Play 12 giây, biểu đồ bậc thang. `time === null` nghĩa là hiện tại.
- `GalaxyCanvas` / `GalaxyMap2D` nhận `visible`; `Planets` và `Moons` chỉ đặt `mesh.count`.
- `app/api/og/[username]/route.tsx` — vẽ thiên hà nhìn từ trên bằng SVG trong `ImageResponse`; CDN giữ 1 ngày.
- `generateMetadata` của trang galaxy thêm `openGraph` và `twitter`. Chưa đặt `metadataBase`: ở local URL ảnh là `http://localhost:3947/...`; sau khi deploy phải kiểm nó ra đúng domain.
- Giới hạn đã biết: Time Machine chỉ phát lại ngày tạo repo, kích thước luôn theo số star hôm nay (GitHub không cho lịch sử star rẻ); repo đã xoá không xuất hiện.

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

1. Commit và đẩy; sau khi Vercel deploy, kiểm `/api/health` (mong `cache: upstash`), `/galaxy/ltpppp` và `/api/repo/ltpppp/brainify`.
2. Điền `GITHUB_TOKEN`, mở `/galaxy/<login>` cho một user và một organization, sửa query nếu GitHub báo lỗi.
3. Deploy Vercel + Upstash, rồi làm phần còn lại của Phase 3 theo GOAL.md.
