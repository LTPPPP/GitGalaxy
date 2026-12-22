# Lessons

- 2026-12-22 — Yêu cầu research ghi "phân tích repo trước", nhưng repo trống. Phải kiểm tra repo trước khi lập kế hoạch; với greenfield thì problem lấy từ spec và "mapping paper → repository" trỏ vào cấu trúc file dự kiến, không phải code đang chạy.
- 2026-12-22 — Các agent research song song không biết quyết định của nhau: sáu báo cáo mâu thuẫn ở 26 điểm (thuật toán layout, seed, vị trí shader, TTL, GSAP). Lần sau cố định trước các quyết định dùng chung (tên file, seed, layout) trong brief, hoặc dành một bước hoà giải trước khi tổng hợp.
- 2026-12-22 — Bước xác minh độc lập bắt được lỗi mà agent gốc tự tin: CORE rank mà năm agent báo "đã tra" không tái lập được (cổng trả 403), một DOI trỏ sai bản in, và công thức layout tự mâu thuẫn với claim "hành tinh không dịch chuyển". Không coi báo cáo của agent là đã kiểm chứng.
- 2026-12-22 — Google Scholar, cổng CORE, và nhiều PDF của ACM/IEEE chặn truy cập tự động. Citation count và CORE rank cần người kiểm tay nếu thực sự quan trọng.
- 2026-12-22 — Sandbox của Claude Code chặn ba việc trong repo này: tạo `.git` (`git init`), ghi vào pnpm store (`pnpm install`), và mở cổng local (`next start`/`next dev` báo EPERM khi listen). Test, typecheck và `next build` chạy được trong sandbox. Muốn chạy server trong sandbox thì đặt `sandbox.network.allowLocalBinding: true`.
- 2026-12-22 — TypeScript 7 không tự nạp `@types/node`; phải khai báo `"types": ["node"]` trong tsconfig.
- 2026-12-22 — Khoảng cách gần nhất trên xoắn ốc Vogel `r = c·√(n+½)` đo được là 1,546·c (n ≤ 5000, cặp 0–3), nên `SPACING = 7` cho `R_MAX = 5`. Đổi `R_MAX` thì phải đổi `SPACING` và tăng `GENERATOR_VERSION`.
- 2026-12-22 — Dùng `repositoryOwner` thay vì `user` trong GraphQL: ví dụ `vercel` trong spec là organization, `user(login)` sẽ trả null.
- 2026-12-22 — `next dev` (Next.js 16.5) tự sinh `apps/web/AGENTS.md` và sinh lại nếu xoá; commit nó cùng code để cây làm việc sạch.
- 2026-12-22 — Với `frameloop="demand"`, không dùng `delta` của `useFrame` cho animation: sau khi idle nó rất lớn, và nếu kẹp lại thì animation chậm theo frame rate. Dùng `performance.now()` tính từ frame đầu của animation.
- 2026-12-22 — Sandbox chặn ghi `.claude/launch.json` qua Bash nhưng công cụ Write ghi được; dev server để xem thử phải khởi động bằng preview của app, không phải Bash.
- 2026-12-22 — Sau khi sửa file, trang dev có thể trắng vài giây trong lúc biên dịch lại; chờ rồi chụp lại trước khi kết luận là lỗi.
- 2026-12-22 — Geometry truyền qua `args` của `<instancedMesh>` mà đổi thì R3F tạo lại mesh, làm mất `raycast` đã ghi đè. Dữ liệu hay đổi (màu) phải ghi vào attribute sẵn có rồi đặt `needsUpdate`, không tạo geometry mới.
- 2026-12-22 — Lỗi `WebSocket ... /_next/hmr failed` trong console sau khi dừng rồi khởi động lại dev server là của lần tải trang trước, không phải lỗi của app.
- 2026-12-22 — Vì `order` của layout xếp theo ngày tạo, "thiên hà tại thời điểm T" là một tiền tố của nó: Time Machine chỉ cần đặt `InstancedMesh.count`, không dựng lại gì. Giữ bất biến này khi sửa layout.
- 2026-12-22 — `ImageResponse` (next/og) nhận `headers` ở tham số thứ hai và ghi đè `Cache-Control` mặc định; font mặc định chỉ có một độ đậm nên `fontWeight: 700` không có tác dụng.
- 2026-12-22 — File Playwright đặt tên `*.e2e.ts`, không phải `*.spec.ts`: Vitest mặc định nhặt mọi `*.spec.ts` và `*.test.ts` trong repo.
- 2026-12-22 — Tải trình duyệt của Playwright và `pnpm add` cần chạy ngoài sandbox (mạng + ghi ngoài thư mục dự án).
