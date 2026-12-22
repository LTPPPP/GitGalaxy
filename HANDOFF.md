# HANDOFF

Cập nhật: 2026-12-22

## Trạng thái

- Phase 1 đã dựng xong, chưa commit. `pnpm test` (22 test), `pnpm typecheck`, `pnpm build` đều pass.
- Đã chạy thử server local không có token: `/api/health` 200, username sai 400, chữ hoa 308 về chữ thường, thiếu `GITHUB_TOKEN` 503 `no-store`.
- **Chưa gọi GitHub thật lần nào.** Query GraphQL và schema response chỉ được test bằng fixture.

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

1. Điền `GITHUB_TOKEN`, gọi `/api/galaxy/<login>` cho một user và một organization, sửa query nếu GitHub báo lỗi.
2. Commit, đẩy lên GitHub, kiểm CI.
3. Bắt đầu Phase 2 theo GOAL.md.
