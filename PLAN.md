# PLAN chuyển giao onthi → thayvinh.vn

Ngày lập: 02/12/2026. Cập nhật 02/12 theo QA độc lập + gói AI độc lập.

> **BẢN NHÂN BẢN AI-ONLY (PROMPT 02/12, phương án A) — đọc trước:** `PROMPT-TRIEN-KHAI.md` là nguồn ưu tiên, ghi đè mọi điểm DỪNG/câu hỏi trong file này. Phạm vi chỉ: đăng nhập email+mật khẩu, chat AI `/hoc/ai`, quản trị AI. AI chạy trong web bằng `ai-standalone/` (không CRM). **Bỏ qua** mục 8 (chuyển dữ liệu, auth.users), mục 9 C2–C7, phần video/SePay/Google/nạp tiền của mục 10, và mục 12 (đã chốt trong PROMPT). Không chuyển dữ liệu: Supabase mới bắt đầu trống. Các mục còn lại là tham khảo.
Ký hiệu: **[ĐÃ XÁC MINH]** đọc từ mã/git ngày 02/12; **[CHƯA XÁC MINH]** cần kiểm khi triển khai.

## 1. Mục tiêu
- Bản AI-only: chạy đăng nhập, AI chat `/hoc/ai` và quản trị AI ở `https://thayvinh.vn/hoc`. (Khóa học, video, tiến độ, thông báo, nạp tiền AI: ẩn.)
- Hosting: Mắt Bão gói **Vibe Host** của Thầy Vinh. Cơ sở dữ liệu: **Supabase project riêng** của thầy.
- Hệ cũ `onthi.thayvinhtoan.vn` chạy song song tới khi GO và thêm tối thiểu 14 ngày sau.
- Bản AI-only không chuyển dữ liệu (DB mới trống); hệ cũ không bị đụng.

## 2. Nguồn đã xác minh
| Mục | Giá trị | Trạng thái |
|---|---|---|
| Repo gốc local | `Thầy Vinh Toán/elearning-restore-ai` | [ĐÃ XÁC MINH] |
| Remote | `github.com/manhlifecom-prog/vercel-elearning` (public) | [ĐÃ XÁC MINH] remote, visibility PUBLIC (QA `gh repo view` 02/12) |
| HEAD đã commit | `8750be8` "Preserve streaming cache controls through the AI proxy" | [ĐÃ XÁC MINH] |
| WIP chưa commit trong repo gốc | 16 file sửa + 15 mục mới (xem dưới) | [ĐÃ XÁC MINH] `git status` |
| Live `onthi.thayvinhtoan.vn` | Vercel project `vercel-elearning`, bản deploy production = HEAD + WIP | theo `ads-ops/onthi-ui-speed-20261202/BAO-CAO.md` (đối chiếu trước đó, không đọc lại live hôm nay) |
| Bản live đã chép thành commit | `9a28a16` "Snapshot live tree: HEAD 8750be8 + Codex WIP" (31 file, +2066/−136) | [ĐÃ XÁC MINH] |
| **NGUỒN CHUYỂN GIAO ĐỢT 1 = GIAO DIỆN CŨ (bản live)** | nhánh remote `onthi-live-giao-dien-cu-20261202` = commit `9a28a16` (Chủ tịch 02/12: "Chuyển giao giao diện cũ trước, giao diện mới update sau") | [ĐÃ XÁC MINH] đã push |
| Giao diện MỚI (thiết kế lại hẳn, update SAU đợt 1) | nhánh remote `onthi-giao-dien-moi-20261202`, HEAD `cc7bb8f` (đăng nhập + Thầy Vinh AI + quản trị, hệ tokens "vở ô ly"); chưa QA độc lập/chưa preview. Nhánh `onthi-ui-speed-20261202` (`e192730`) chỉ là bản thu gọn bố cục, không dùng. | [ĐÃ XÁC MINH]; QA độc lập PASS có điều kiện (`ads-ops/onthi-ui-speed-20261202/QA-doc-lap.md`) |
| Commit trên nhánh sau 8750be8 | `9a28a16` → `eee85a2` (demo mode badge) → `3fcb1dc` (UI rail/history/login/admin) → `9f0e1a8` → `9aa7c41` | [ĐÃ XÁC MINH] |
| Còn chờ của bản UI mới | chưa preview/QA thật bằng tài khoản test; Chủ tịch muốn thiết kế mới hẳn (bản hiện tại mới là thu gọn bố cục) | theo QA-doc-lap.md |
| Writer onthi hiện tại | TV1/Claude (Codex đã dừng code) | theo giao việc 02/12 |

WIP billing/AI có trong bản live (nằm trong `9a28a16`, ĐÃ có trên remote qua nhánh `onthi-live-giao-dien-cu-20261202`):
- Mới: `src/app/admin/billing/`, `src/app/api/billing/` (webhook SePay), `src/components/AiBillingPanel.tsx`, `TeacherAvatar.tsx`, `src/lib/ai-billing-quote.ts(+test)`, `ai-billing-sepay.ts(+test)`, `consume-answer-stream.ts(+test)`, `default-tutor.ts`, `text-reveal.ts(+test)`.
- Sửa: `next.config.ts`, `src/app/admin/ai/actions.ts`, `ai-workspace.css`, `globals.css`, `AdminConsole.tsx`, `AdminNavigation.tsx`, `AiMessageBubble.tsx`, `PracticeDocumentManager.tsx`, `StaffAccessPanel.tsx`, `TeachingAgentAdmin.tsx`, `TeachingAgentPicker.tsx`, `TeachingAgentSettings.tsx`, `ThayVinhAiWorkspace.tsx`, `src/lib/app-origin.ts`, `public-auth.test.ts`, `thay-vinh-ai-portal-contract.test.ts`.
- `deployments/`, `outputs/` chưa commit: **không** đưa vào nguồn (tệp vận hành).

Lấy nguồn ĐỢT 1 (giao diện cũ = bản live):
```
git clone https://github.com/manhlifecom-prog/vercel-elearning.git onthi-src
cd onthi-src && git checkout onthi-live-giao-dien-cu-20261202
git rev-parse --short HEAD   # phải ra 9a28a16
```
Giao diện mới làm ĐỢT SAU: `git checkout onthi-giao-dien-moi-20261202` (HEAD hiện `cc7bb8f`) — chỉ dùng khi Chủ tịch duyệt bản giao diện mới. Repo `vercel-elearning` public: người nhận clone được, không cần cấp quyền.

## 3. Kiến trúc hiện tại (nguồn chuyển giao `9a28a16`; QA 02/12 đối chiếu `process.env.*` ở `9a28a16` khớp `.env.example`)
### 3.1 Khung
- Next.js **16.2.9** (Turbopack build), React 19.2.4, TypeScript. `basePath: "/hoc"`. Server Actions body 4mb.
- Có SSR, Route Handlers, Server Actions, và **`src/proxy.ts`** (thay middleware ở Next 16) chạy trên mọi `/hoc/:path*` để làm mới cookie Supabase (`auth.getClaims()`), không redirect.
- Node: repo **không khai `engines`/.nvmrc**; Next 16 yêu cầu Node **≥ 20.9**.
- `vercel.json`: chỉ `regions: ["sin1"]`. Route có `preferredRegion = "sin1"`, `dynamic = "force-dynamic"`, `/api/ai/[...path]` có `maxDuration = 120` (giây).
- Lệnh: `npm ci` / `npm run build` (`next build`) / `npm start` (`next start`) / `npm test` (node --test, src/lib) / `npm run lint`. Repo có cả `package-lock.json` và `pnpm-lock.yaml`: chọn một (đề xuất npm theo package-lock).

### 3.2 Route Handlers
- `api/ai/[...path]`: ở `9a28a16` là **proxy** (bản AI-only THAY bằng `ai-standalone/examples/route.ts`, AI chạy trong web) GET/POST/PATCH/DELETE tới `CRM_API_ORIGIN` (mặc định trỏ CRM của hệ cũ) với danh sách path cho phép (bootstrap, teaching-agents, conversations, messages, consent…). **Bộ não AI chat không nằm trong repo này** — nằm ở CRM Thầy Vinh. Response là stream.
- `api/ai/profile`, `api/billing/sepay` (webhook SePay, xác thực `TVT_AI_BILLING_SEPAY_SECRET`, giới hạn 32KB), `api/integrations/crm/members` (GET, xác thực `CRM_ELEARNING_SHARED_SECRET`).
- `auth/google`, `auth/register`, `auth/register/resend`, `auth/callback`, `reset-password`.

### 3.3 Supabase
- Auth: email/mật khẩu + **Google OAuth** (`signInWithOAuth provider google`), redirect về `membershipUrl("/auth/callback")`.
- Bảng web dùng (ở DB live hiện là schema `crm_thay_vinh` của project dùng chung; ở Supabase mới của thầy là `public`): `elearning_profiles, elearning_courses, elearning_sections, elearning_lessons, elearning_video_assets, elearning_enrollments, elearning_progress, elearning_active_sessions, elearning_access_events, elearning_notifications, elearning_notification_reads, elearning_consultation_requests`, và AI: `ai_teaching_agents, ai_practice_documents, ai_material_folders, ai_agent_grants, ai_agent_requests, ai_billing_payments, ai_billing_wallet, ai_billing_usage, ai_billing_settings`, RPC `ai_billing_teacher_totals`.
- Migrations trong repo nguồn `supabase/migrations/` (8 tệp, theo thứ tự tên): `20260716090000_member_access_single_session`, `20260716103000_course_lesson_counts`, `20260801090000_tvt_membership_access_model`, `20260801113000_tvt_membership_rls_hardening`, `20260801120000_tvt_entitlement_basis_boundary`, `20260801121000_tvt_free_secret_catalog`, `20260819174003_student_portal_features`, `20261111120000_elearning_manager_role`. Có thêm `supabase/schema.sql` (nền) và `seed-content.sql`.
- **Bản AI-only dùng `ai-standalone/supabase/migrations/0001–0010` của kit (schema `public`, không phụ thuộc repo private).** Ghi chú lịch sử: **thiếu trong repo nguồn:** bảng `ai_*`, `ai_billing_*`, `elearning_consultation_requests` không có migration ở đây. Migrations tương ứng nằm ở repo CRM private (người nhận không có, schema `crm_thay_vinh`, không dùng) (`20261109100000_onthi_teaching_agents`, `20261109101000_onthi_practice_materials`, `20261109160000_onthi_agent_meeting_alignment`, `20261112112333_onthi_ai_prepaid_billing`, `20261112120005_onthi_ai_billing_retention_indexes`, `20261112120805_onthi_builtin_tutor_configuration`, `20261114070120_onthi_profile_identity_anchor`) [CHƯA XÁC MINH là đủ và khớp DB live; `elearning_consultation_requests` chưa thấy migration].
- Script `scripts/migrate-to-crm.mjs` cho thấy dữ liệu onthi đã từng được chuyển từ project Supabase onthi cũ sang **Supabase CRM dùng chung** (hệ sinh thái Mạnh Marketing). Project nào đang là nguồn thật hiện tại: [CHƯA XÁC MINH — đọc env Vercel production, chỉ tên/host, không in khóa].
- Storage: bucket `thay-vinh__ai-knowledge` (avatar gia sư AI, tài liệu luyện tập; signed URL 1 giờ). Policy bucket: [CHƯA XÁC MINH, chưa thấy trong migrations repo nguồn].

### 3.4 Dịch vụ ngoài
- Cloudflare R2 (S3 API) + Cloudflare Stream/API (video, upload) qua `src/lib/cloudflare.ts`.
- CRM của hệ cũ: AI chat, teaching agents (proxy).
- SePay: webhook nạp tiền AI (`/hoc/api/billing/sepay`).
- Email Auth: do Supabase Auth gửi (SMTP của project) [CHƯA XÁC MINH cấu hình SMTP tùy chỉnh].
- Không gọi OpenAI trực tiếp trong repo này (AI nằm sau CRM). Smax không có trong repo này.

### 3.5 Biến môi trường
Xem `config/.env.example` (quét `process.env.*` trong `src/`, `scripts/`, `next.config.ts`).

### 3.6 Phần GẮN CỨNG domain — bắt buộc sửa mã trước khi chạy ở thayvinh.vn
Danh sách đầy đủ và cách sửa: **PROMPT-TRIEN-KHAI.md bước 2–4** (project-binding, public-auth, app-origin, api/ai/profile, layout, SessionGuard, LoginForm, AppShell/WorkspaceNav, next.config, 7 chỗ redirect sau đăng nhập). Tóm tắt:
- `src/lib/supabase/project-binding.ts`: chỉ nhận 2 ref cũ, ref khác `throw` → thêm nhánh `'public'` cho ref mới (hằng số), cập nhật test.
- `src/lib/public-auth.ts` `PRODUCTION_FORM_ORIGINS`: thêm `https://thayvinh.vn`, `https://www.thayvinh.vn`, domain thử của host; bỏ regex preview Vercel cũ.
- `src/lib/app-origin.ts`: `TVT_MEMBERSHIP_ORIGIN = "https://onthi.thayvinhtoan.vn"` → `https://thayvinh.vn`.
- `next.config.ts`: redirects theo host domain Vercel cũ và `onthi.thayvinhtoan.vn` → thêm luật cho `thayvinh.vn` (`/` → `/hoc`).
- `src/lib/public-auth.test.ts` kiểm domain cũ → cập nhật test.
- `TVT_PUBLIC_ORIGIN = "https://thayvinhtoan.vn"`: giữ (đã chốt trong PROMPT).
- basePath `/hoc`: giữ (đã chốt trong PROMPT).

## 4. Mắt Bão Vibe Host — KHÔNG giả định giống Vercel
Thông tin gói chưa có [CHƯA XÁC MINH toàn bộ]. Câu hỏi/thử nghiệm bắt buộc (ghi kết quả + bằng chứng):
1. Có chạy tiến trình Node lâu dài không (Node app/PM2/Passenger/Docker)? Phiên bản Node chọn được? Cần ≥ bản Next 16.2.9 yêu cầu.
2. Chạy được `npm ci && npm run build && npm start` (hoặc `output: "standalone"` + `node server.js`) không? RAM khi build (Next build thường cần ≥ 2GB) — nếu thiếu thì build ở máy/CI rồi tải bản standalone lên.
3. SSR + Route Handlers + `proxy.ts` hoạt động sau reverse proxy (Nginx/LiteSpeed)? Header `x-forwarded-*`, cookie `Secure`.
4. **Streaming response** cho `/hoc/api/ai/*`: proxy có buffer không? Thử: endpoint trả từng chunk mỗi 1s trong 60s, đo thời điểm nhận chunk đầu bằng `curl -N`.
5. Timeout yêu cầu tối đa (cần ≥ 120s cho AI), giới hạn bộ nhớ/CPU tiến trình, số tiến trình, tự khởi động lại khi crash/reboot.
6. Biến môi trường: đặt ở panel hay `.env` trên đĩa; quyền đọc tệp; có bị lộ qua web root không.
7. Cron (nếu sau này cần), ghi file (thư mục `.next/cache` cần ghi được).
8. Kênh deploy: git pull / SSH / panel upload / CI. Có SSH không?
9. Domain/SSL: gắn `thayvinh.vn`, SSL Let's Encrypt tự gia hạn, HTTP→HTTPS.
10. CDN/cache phía trước: tắt cache cho `/hoc/api/*` và trang có cookie.
11. Vị trí máy chủ (độ trễ tới Supabase region đã chọn, tới Cloudflare, CRM).
12. Băng thông/tháng, sao lưu, nhật ký lỗi xem ở đâu.

Chạy `scripts/check-host.sh` trên máy chủ (qua SSH) để lấy phiên bản Node/npm, RAM, quyền ghi, kết nối ra ngoài.

**Phương án B** (khi Vibe Host không chạy Node SSR/stream/timeout 120s):
- B1: Vercel project mới **thuộc tài khoản của thầy**, gắn domain `thayvinh.vn`; Mắt Bão giữ domain/DNS (Vercel chỉ làm host). Ít rủi ro nhất vì mã đang chạy trên Vercel.
- B2: Cloudflare (Workers qua OpenNext) — cần thử tương thích Next 16 + `proxy.ts` [CHƯA XÁC MINH].
- B3: VPS Mắt Bão (nếu có) chạy Node + PM2 + Nginx.
Không dùng xuất tĩnh (`output: export`): app cần SSR, auth cookie, route handlers.

## 5. Supabase riêng của thầy
1. Thầy tạo project mới trong **tổ chức Supabase của thầy** (region gần máy chủ đích, đề xuất Singapore). Người triển khai không tự tạo tổ chức/mời thành viên.
2. Thứ tự (schema `public`): `supabase/schema.sql` của repo nguồn → 8 migration repo nguồn theo tên → `ai-standalone/supabase/migrations/0001` → `0010` của kit. `0001` suy từ mã [CHƯA XÁC MINH với DB gốc]; `0010` thêm cột `practice_seconds` mà quản trị AI và chat dùng. `0008` (trợ lý mặc định) cần 1 admin active → chạy lại sau khi tạo admin.
3. Chạy trên project **mới, rỗng** (theo PROMPT, không cần xin duyệt); ghi lại lỗi.
4. Kiểm RLS: mọi bảng `public` dùng bởi web có `enable row level security`; thử bằng tài khoản học viên test: chỉ đọc khóa được ghi danh, chỉ ghi tiến độ của mình; tài khoản admin/manager thấy đúng phần.
5. Storage: tạo bucket `thay-vinh__ai-knowledge` private, policy chỉ service role ghi, đọc qua signed URL.
6. Auth: xem `config/supabase-auth-urls.md` (Site URL `https://thayvinh.vn/hoc`, redirect `/hoc/auth/callback`, Google TẮT, SMTP riêng bắt buộc, mẫu Reset Password có `{{ .Token }}`).
7. AI: đã giải bằng phương án A (AI chạy trong web, đọc/ghi cùng Supabase mới với quản trị AI). Không còn phụ thuộc CRM.

## 6. DNS/SSL cho thayvinh.vn
**Cập nhật 02/12 (Chủ tịch):** đích đổi từ vip.onthi.ai sang **thayvinh.vn**; tên miền và hosting Vibe Host cùng ở Mắt Bão. [CHƯA XÁC MINH] bản ghi hiện có của thayvinh.vn (A/MX/TXT) — phải chụp lại và giữ nguyên MX/TXT (email) khi sửa. Chọn gốc `thayvinh.vn` hay `www`/subdomain: hỏi người dùng.
Xem `config/dns-thayvinh-vn.md`. Giá trị A/CNAME lấy từ panel Mắt Bão (hoặc Vercel nếu B1), không đoán IP. Hạ TTL xuống 300 trước cắt chuyển 24–48 giờ.

## 7. Build/test/deploy
```
npm ci
npm test          # node --test src/lib/*.test.ts
npm run lint
npm run build     # next build
npm start         # next start (PORT do host cấp)
```
Host thường (không phải Vercel), Node ≥ 20.9:
```
PORT=<cổng host> HOSTNAME=0.0.0.0 npm start
# hoặc standalone: thêm output: "standalone" vào next.config.ts, build, rồi
cp -r .next/static .next/standalone/.next/static && cp -r public .next/standalone/public
PORT=<cổng host> HOSTNAME=0.0.0.0 node .next/standalone/server.js
```
Reverse proxy: tắt buffer cho `/hoc/api/ai/*` (stream), timeout đọc ≥ 120 s, chuyển `X-Forwarded-Proto` + `Host` (cookie `Secure`). Gốc `/` redirect `/hoc` theo host `thayvinh.vn` trong `next.config.ts`. Kiểm `https://thayvinh.vn/hoc/login`. Deploy thử ở domain tạm trước, chỉ trỏ Supabase mới.

## 8. Dữ liệu: backup, chuyển, kiểm đếm (KHÔNG áp cho bản AI-only)
- Bảng cần chuyển: toàn bộ `elearning_*` và `ai_*` ở mục 3.3; Storage object bucket `thay-vinh__ai-knowledge`; video ở Cloudflare giữ nguyên (chỉ cấp khóa R2/Stream cho host mới hoặc chuyển tài khoản Cloudflare — hỏi thầy).
- Lịch sử chat AI (conversations/messages) nằm ở CRM [CHƯA XÁC MINH tên bảng] — chuyển cùng nếu AI backend đi theo.
- **auth.users**: chuyển bằng `pg_dump` schema `auth` bảng `users`, `identities` trực tiếp DB→DB do chủ dữ liệu (Chủ tịch/thầy) chạy, giữ nguyên `id` để khóa ngoại khớp, giữ mật khẩu băm (người dùng không phải đặt lại). Tệp dump chỉ ở máy chủ dữ liệu, mã hóa, xóa sau khi xác nhận; **không** vào repo, không vào chat. Người dùng Google: identity chuyển theo; Google OAuth client phải thêm redirect mới.
- Kiểm đếm: chạy `scripts/count-tables.sql` trên nguồn và đích, lưu kết quả (chỉ số đếm, không dữ liệu) vào báo cáo; thêm checksum theo cột id (`md5(string_agg(id::text, ',' order by id))`). Khớp 100% mới qua.
- Thanh toán: số dư ví AI (`ai_billing_wallet`) và tổng `ai_billing_payments` phải khớp từng giáo viên (RPC `ai_billing_teacher_totals`).
- Webhook SePay: đổi URL webhook sang `https://thayvinh.vn/hoc/api/billing/sepay` chỉ tại thời điểm cắt chuyển (thầy/Chủ tịch làm trong SePay).

## 9. Cắt chuyển và ROLLBACK (bản AI-only chỉ dùng C0, C1, C4 và rollback DNS)
| Bước | Việc | Rollback |
|---|---|---|
| C0 | Hệ mới chạy ở domain thử, QA PASS, dữ liệu thử khớp | Không cần |
| C1 | Hạ TTL DNS 300s | Nâng lại TTL |
| C2 | Thông báo bảo trì ngắn; **đóng băng ghi** hệ cũ (tắt đăng ký/nạp tiền/chat, giữ xem) | Mở lại ghi hệ cũ |
| C3 | Dump/chuyển phần chênh + auth.users; đếm lại | Bỏ DB mới, hệ cũ mở ghi |
| C4 | Đổi DNS `thayvinh.vn` → host mới (domain mới nên hệ cũ không bị ảnh hưởng) | Trỏ DNS về trang tạm hoặc gỡ bản ghi |
| C5 | Đổi webhook SePay, Google redirect, `CRM` liên kết | Đổi lại URL cũ |
| C6 | Chuyển hướng `onthi.thayvinhtoan.vn` → `thayvinh.vn` (chỉ khi GO thêm lần nữa) | Gỡ redirect trên Vercel cũ |
| C7 | Theo dõi 14 ngày; giữ Vercel + Supabase cũ, không xóa | Quay về hệ cũ: gỡ redirect C6, đồng bộ ngược dữ liệu ghi mới (cần script đếm chênh) |
Lưu ý: sau C6, dữ liệu ghi mới ở hệ mới; rollback phải đồng bộ ngược (đăng ký/nạp tiền mới) — ghi danh sách id thay đổi từ thời điểm C4.

## 10. Tiêu chí GO/NO-GO và checklist QA (bản AI-only: theo 7 điều kiện XONG trong PROMPT; dòng Google/video/nạp tiền/đếm dữ liệu dưới đây bỏ qua)
GO khi đủ: host đạt mục 4 (stream + timeout 120s), build/test PASS trên đúng SHA, migrations chạy sạch trên DB rỗng, RLS kiểm đạt, đếm dữ liệu khớp 100%, QA dưới đây PASS bởi QA độc lập, có lời duyệt của Chủ tịch/thầy. Thiếu một → NO-GO.

QA sau chuyển (tài khoản test, không dùng tài khoản học viên thật):
- [ ] Đăng ký, đăng nhập email/mật khẩu, quên mật khẩu (thư về đúng link thayvinh.vn), đăng xuất, đăng nhập Google.
- [ ] Một phiên duy nhất (`elearning_active_sessions`) vẫn hoạt động.
- [ ] Học viên chỉ thấy khóa được ghi danh; admin/manager thấy console đúng quyền.
- [ ] Video phát (Cloudflare), tiến độ lưu và hiện lại sau refresh.
- [ ] `/hoc/ai`: chọn gia sư, gửi câu, **chữ stream dần** (không đợi cả câu), lịch sử hiện lại, câu dài > 60s không bị cắt.
- [ ] Nạp tiền AI: webhook SePay thử bằng payload test (không giao dịch thật) → ví cộng đúng; secret sai → 401.
- [ ] Thông báo, hồ sơ, tài liệu luyện tập (signed URL ảnh avatar/tài liệu).
- [ ] Ảnh chụp 390px và 1440px các trang: login, dashboard, learn, ai, admin.
- [ ] Không lỗi console/5xx; thời gian tải trang đầu so với hệ cũ.

## 11. Rủi ro
- Vibe Host là hosting chia sẻ, có thể không chạy Node SSR/stream lâu → phương án B.
- (Đã giải bằng phương án A) AI chat từng phụ thuộc CRM + DB dùng chung. Rủi ro còn lại: `0001_core_ai.sql` suy từ mã, có thể lệch kiểu/ràng buộc so với DB gốc → thử chat thật trên DB mới.
- Thiếu migration cho một số bảng/bucket policy → phải dựng lại từ schema live, dễ lệch.
- Domain gắn cứng trong mã → quên sửa sẽ làm link email/Google quay về domain cũ.
- Chuyển auth.users sai cách làm mất đăng nhập hoặc vi phạm dữ liệu cá nhân.
- (Đã xử lý) bản live đã push thành `9a28a16` trên nhánh `onthi-live-giao-dien-cu-20261202`.
- Hai lockfile (npm/pnpm) có thể cài khác phiên bản.

## 12. Câu hỏi lịch sử (bản AI-only: ĐÃ CHỐT trong PROMPT — không hỏi lại; chỉ dừng theo 5 trường hợp DỪNG)
1. Chi tiết gói Mắt Bão Vibe Host (tên gói, có Node.js? SSH? RAM? timeout?), người có quyền panel.
2. Supabase mới: thầy tạo project (URL, anon key, service role) và cấp quyền cho người triển khai thế nào.
3. Quyền DNS `thayvinh.vn` (Chủ tịch 02/12: domain và Vibe Host cùng nằm ở Mắt Bão → DNS sửa ngay trong panel Mắt Bão; [CHƯA XÁC MINH] ai giữ tài khoản). `thayvinh.vn` hiện đang chạy gì? Nếu đang có site/email thì KHÔNG đè gốc: dùng subdomain hoặc cắt chuyển riêng có duyệt.
4. AI backend (CRM của hệ cũ, gia sư AI, lịch sử chat, ví AI) chuyển theo sang hệ của thầy hay vẫn dùng CRM chung?
5. Video Cloudflare: giữ tài khoản Cloudflare hiện tại hay chuyển sang tài khoản của thầy?
6. URL mới giữ `/hoc` hay về gốc `thayvinh.vn/`? Link "trang bán hàng" vẫn về thayvinhtoan.vn?
7. Sau cắt chuyển, `onthi.thayvinhtoan.vn` chuyển hướng sang thayvinh.vn hay chạy song song lâu dài?
8. (Đã chốt 02/12) Đợt 1 chuyển GIAO DIỆN CŨ `9a28a16`; giao diện mới cập nhật sau.
9. Google OAuth client: dùng client hiện tại (thêm redirect) hay thầy tạo client mới?
