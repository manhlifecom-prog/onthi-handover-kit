# PROMPT triển khai — CHẾ ĐỘ TỰ LÀM (chốt 02/12/2026, phương án A: AI chạy trong web)

**File này là NGUỒN ƯU TIÊN.** Nó ghi đè mọi điểm "DỪNG, xin duyệt" và mọi câu hỏi trong SKILL.md, PLAN.md và các file khác của kit. Chỉ dừng ở 5 trường hợp trong mục DỪNG. Làm tới khi XONG theo tiêu chí hoàn thành, không dừng giữa chừng để báo tiến độ.

## Nhiệm vụ
Chạy web ôn thi ra **https://thayvinh.vn** (giữ basePath `/hoc`, URL học viên là `https://thayvinh.vn/hoc`) trên hosting **Mắt Bão Vibe Host**, dùng **Supabase của người dùng (Thầy Vinh)** và **khóa OpenAI của thầy**.
Mã nguồn: repo public `manhlifecom-prog/vercel-elearning`, nhánh `onthi-live-giao-dien-cu-20261202` (HEAD phải là `9a28a16`). Bộ AI: thư mục `ai-standalone/` trong kit này.

Đây là bản NHÂN BẢN RIÊNG, chạy độc lập, **không phụ thuộc CRM hay hệ thống của anh Mạnh**. Hệ hiện tại (onthi.thayvinhtoan.vn, Supabase, CRM) giữ nguyên, không đụng.

PHẠM VI chỉ gồm: (1) ĐĂNG NHẬP email + mật khẩu, (2) CHAT AI `/hoc/ai`, (3) QUẢN TRỊ AI (`/hoc/admin/ai`: giáo viên AI, tài liệu luyện tập, người dùng/quyền cần cho quản trị AI). Mọi thứ khác ẨN khỏi menu và route (xem bước 4). Sau đăng nhập vào thẳng `/hoc/ai`. Giữ nguyên giao diện của phần còn lại.

Đã chốt sẵn, không hỏi lại: giữ basePath `/hoc`; giữ `TVT_PUBLIC_ORIGIN` (link trang bán hàng về thayvinhtoan.vn) nhưng các link đó nằm trong menu bị ẩn; không dùng Cloudflare/video; không dùng Google; không dùng SePay/ví AI; không dùng `CRM_API_ORIGIN`.

## Các bước (tự làm, không cần hỏi)

### 1. Lấy mã và ghép AI (phương án A)
1. `git clone https://github.com/manhlifecom-prog/vercel-elearning.git onthi-src && cd onthi-src && git checkout onthi-live-giao-dien-cu-20261202 && git rev-parse --short HEAD` → phải ra `9a28a16`. Làm trên nhánh mới, ví dụ `thayvinh-vn`.
2. Chép `ai-standalone/src/ai/*.ts` của kit vào `src/lib/thay-vinh-ai/`. Bỏ đuôi `.ts` trong import tương đối:
   `sed -i -E 's#(from "\./[a-z-]+)\.ts"#\1"#; s#(from '"'"'\./[a-z-]+)\.ts'"'"'#\1'"'"'#' src/lib/thay-vinh-ai/*.ts` (macOS: `sed -i ''`).
3. Thay toàn bộ `src/app/api/ai/[...path]/route.ts` (đang là proxy `fetch` sang CRM) bằng `ai-standalone/examples/route.ts`. Bản mới **giữ bước kiểm đăng nhập** (`getMembershipAccess` + `getSession`) rồi gọi `handleAiRequest` ngay trong web; danh sách đường cho phép nằm trong `handlers.ts`. Giao diện chat không phải sửa (đường `/hoc/api/ai/*` và dạng dữ liệu giữ nguyên).
4. Xóa mọi chỗ dùng `CRM_API_ORIGIN`; không đặt biến này.
5. Chép `ai-standalone/tests/standalone.test.ts` nếu muốn chạy kèm; tối thiểu chạy `npm test` của web + test của gói (xem `ai-standalone/README.md`).

### 2. Sửa mã cho Supabase mới và domain mới (lỗi chặn nếu bỏ qua)
- `src/lib/supabase/project-binding.ts`: chỉ nhận 2 project ref cũ, mọi ref khác `throw` → mọi trang 500. Thêm nhánh trả `'public'` cho ref project mới (ghi ref thành hằng số trong mã, KHÔNG đọc schema từ env); cập nhật `project-binding.test.ts`.
- `src/lib/public-auth.ts` (`PRODUCTION_FORM_ORIGINS`): thêm `https://thayvinh.vn`, `https://www.thayvinh.vn` và domain thử của host (gỡ sau khi xong); bỏ regex preview Vercel cũ. Cập nhật `public-auth.test.ts`.
- `src/lib/app-origin.ts`: `TVT_MEMBERSHIP_ORIGIN` → `https://thayvinh.vn` (dùng cho link trong thư xác nhận/khôi phục).
- `src/app/api/ai/profile/route.ts:8`: đang so `origin` với `new URL(request.url).origin`; sau reverse proxy Node ra `http://localhost:PORT` → 403. Đổi sang so với origin công khai (`https://thayvinh.vn`, lấy từ `app-origin.ts`).
- `src/app/layout.tsx` (`metadataBase`), `src/components/SessionGuard.tsx` (đẩy về domain cũ khi bị đá phiên), `src/components/LoginForm.tsx` (link bimat), `AppShell.tsx` / `WorkspaceNav.tsx` (link mathcoaching): đổi sang thayvinh.vn hoặc ẩn.
- `next.config.ts`: thêm redirect theo host `thayvinh.vn` và `www.thayvinh.vn`: `/` → `/hoc`, `www` → gốc.

### 3. Sau đăng nhập vào thẳng `/hoc/ai`
Mọi đích sau đăng nhập đi qua `freeGiftLearningUrl()` (khóa học tặng, đã ẩn). Cách gọn nhất: trong `src/lib/app-origin.ts` cho `freeGiftLearningUrl()` trả `membershipUrl("/ai")`. Hàm này được gọi ở 7 chỗ redirect: `src/app/actions.ts:91`, `auth/callback/route.ts:43`, `auth/password/route.ts:67`, `auth/recovery/verify/route.ts:71`, `auth/register/route.ts:78`, `login/page.tsx:8`, `page.tsx:7` (đã đếm ở `9a28a16`). Nếu sửa từng chỗ thì phải đủ 7. Kiểm: đăng nhập, đăng ký, đổi mật khẩu xong đều về `/hoc/ai`.

### 4. Ẩn ngoài phạm vi
- Menu: `src/components/WorkspaceNav.tsx`, `AppShell.tsx`, `AdminNavigation.tsx` chỉ còn "Thầy Vinh AI" và "Quản trị AI".
- Route chặn (trả `notFound()` hoặc redirect `/ai`): `catalog`, `courses`, `learn`, `products`, `materials`, `dashboard`, `progress`, `notifications`, `tests`, `support`, `admin/studio`, **`admin/billing`**, `admin/communications`, `auth/google`, `api/billing/sepay`, `api/integrations/crm/members`. Giữ: `login`, `reset-password`, `auth/*` còn lại, `ai`, `admin/ai`, `api/ai/*`; `profile`/`tai-khoan` giữ nếu cần đổi mật khẩu, ngược lại ẩn.
- Ví AI: ẩn `AiBillingPanel` trong chat. Ngân sách AI ở gói (`ai_billing_settings`) **mặc định tắt**; giữ tắt. Không tạo `ai_billing_payments` (đã bỏ).

### 5. Supabase (project mới, rỗng, region Singapore)
Kết nối qua connector; không có thì Supabase CLI hoặc hướng dẫn người dùng làm ở dashboard rồi tiếp tục. Chạy theo thứ tự, tất cả ở schema **`public`**:
1. `supabase/schema.sql` của repo nguồn.
2. 8 migration `supabase/migrations/*` của repo nguồn, theo tên.
3. 10 migration AI của kit: `ai-standalone/supabase/migrations/0001` → `0010`.
   - Đã đối chiếu với `src/app/admin/ai/actions.ts`: các bảng quản trị dùng (`ai_teaching_agents`, `ai_practice_documents`, `ai_material_folders`, `ai_agent_grants`, `ai_agent_requests`) và bucket private `thay-vinh__ai-knowledge` đều được tạo trong 0001–0004; cột `practice_seconds` thiếu ở 0001–0009 nên kit thêm `0010`.
   - `0001_core_ai.sql` (bảng hội thoại/tin nhắn/consent/an toàn) **suy ra từ mã, CHƯA XÁC MINH** với DB gốc: chạy xong phải thử chat thật; lỗi cột thì sửa migration và ghi lại.
   - `0008` tạo trợ lý mặc định "Thầy Vinh AI" chỉ khi đã có 1 admin `status='active'` → chạy lại `0008` sau bước 6 (an toàn, `on conflict do nothing`).
4. Auth: Site URL `https://thayvinh.vn/hoc`; Redirect URLs `https://thayvinh.vn/hoc/auth/callback`, `https://thayvinh.vn/hoc/**` (+ domain thử của host khi QA). **Tắt Google.** Giữ xác nhận email.
5. **Email phải dùng SMTP riêng**: bộ gửi mặc định của Supabase chỉ gửi tới email thành viên của project và giới hạn rất thấp → học viên thật không nhận thư. Cấu hình SMTP riêng (Authentication → SMTP Settings). Chưa có thông tin SMTP → DỪNG 4. Thư do Supabase Auth gửi qua `signUp` (register), `auth.resend` (gửi lại), `resetPasswordForEmail` (quên mật khẩu); mã web không có khóa email riêng.
6. **Quên mật khẩu là mã OTP**, không phải link (`auth/recovery/verify/route.ts` dùng `verifyOtp type recovery`). Sửa mẫu thư "Reset Password" có `{{ .Token }}` (mã 6 số). Kiểm bằng cách nhập mã.

### 6. Tài khoản quản trị đầu tiên
Hỏi người dùng đúng 1 lần email quản trị. Người đó tự đăng ký trên web, xác nhận email, đăng nhập 1 lần (hồ sơ tự tạo với `role='student'`). Sau đó chạy trong SQL editor của Supabase (hoặc CLI cục bộ, quyền service role; KHÔNG dán khóa vào chat):
```sql
update public.elearning_profiles
set role = 'admin', status = 'active'
where tenant_key = 'thay-vinh-toan' and lower(email) = lower('<email-quan-tri>');
```
Kiểm `https://thayvinh.vn/hoc/admin/ai` mở được. Trang quản trị dùng `canManageLearning`: vai trò `manager` vào được hay không là CHƯA XÁC MINH, ghi kết quả. Rồi chạy lại `0008`.

### 7. Biến môi trường
Theo `config/.env.example` (chỉ tên biến). Bắt buộc: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PASSWORD_RECOVERY_COOKIE_SECRET`, `OPENAI_API_KEY`, `THAY_VINH_AI_ENABLED`. **`OPENAI_API_KEY` người dùng tự nhập vào panel/.env của host**; chưa có → DỪNG 4 (để `THAY_VINH_AI_ENABLED=false`, làm tiếp phần khác). Kiểm bằng `node scripts/verify-env.mjs .env` (chỉ in tên).

### 8. Build và chạy trên host
- Node **≥ 20.9** (Next 16). `npm ci && npm test && npm run build`.
- Chạy: `PORT=<cổng host cấp> HOSTNAME=0.0.0.0 npm start`. Nếu host cần gói gọn: thêm `output: "standalone"` vào `next.config.ts`, build, chép `.next/static` → `.next/standalone/.next/static` và `public` → `.next/standalone/public`, chạy `node .next/standalone/server.js` với cùng `PORT`/`HOSTNAME`.
- Reverse proxy (Nginx/LiteSpeed/Passenger): **tắt buffer** cho `/hoc/api/ai/*` (Nginx: `proxy_buffering off;` hoặc tôn trọng `X-Accel-Buffering: no`), timeout đọc ≥ 120 giây, chuyển `X-Forwarded-Proto` và `Host` để cookie `Secure` đúng.
- Gắn tên miền theo `config/dns-thayvinh-vn.md`, bật SSL, kiểm HTTP→HTTPS và www→gốc. Kiểm `https://thayvinh.vn/hoc/login`.
- Gặp lỗi: tự sửa và thử lại (tối đa 3 hướng khác nhau cho cùng một lỗi) rồi mới dừng.

## DỪNG và hỏi người dùng CHỈ KHI
1. `thayvinh.vn` đang chạy web hoặc email khác: chụp lại bản ghi DNS hiện có, KHÔNG đè, KHÔNG xóa MX/TXT; hỏi chạy ở gốc hay tên miền con.
2. Vibe Host KHÔNG chạy được Node/SSR/stream 120 giây: báo kết quả 12 phép thử (PLAN mục 4) và đề xuất phương án B (host trên Vercel của thầy, Mắt Bão giữ tên miền), chờ chọn.
3. Việc tốn thêm tiền ngoài gói hiện có (kể cả SMTP trả phí, OpenAI).
4. Cần người dùng đăng nhập panel, dán khóa (`OPENAI_API_KEY`, SMTP), hoặc thao tác chỉ chủ tài khoản làm được (DNS). Nói rõ làm gì, chờ họ xong rồi tiếp tục.
5. Học sinh **dưới 13 tuổi**: mã chặn AI với học sinh có khai ngày sinh < 13 tuổi khi `OPENAI_ZDR_APPROVED` khác `true`. Chỉ đặt `true` khi OpenAI đã duyệt Zero Data Retention cho tài khoản của thầy; hỏi người dùng, không tự đặt.

## Điều kiện bắt buộc trước khi báo XONG (kiểm trên https://thayvinh.vn, báo ĐẠT/KHÔNG ĐẠT từng mục)
0. PHẠM VI: menu chỉ còn Thầy Vinh AI và Quản trị AI; route ngoài phạm vi (kể cả `/hoc/admin/billing`) không mở được.
1. ĐĂNG NHẬP: đăng ký, nhận thư xác nhận (SMTP riêng), đăng nhập email+mật khẩu, tải lại trang vẫn còn phiên, đăng xuất, quên mật khẩu bằng **mã 6 số trong thư**, sau đăng nhập vào `/hoc/ai`, quyền học viên/quản trị đúng.
2. QUẢN TRỊ AI: admin tạo/sửa giáo viên AI (có ảnh đại diện) và tải tài liệu luyện tập thành công.
3. CHAT AI: giáo viên AI vừa tạo ở quản trị **hiện trong chat**; gửi 1 câu hỏi, nhận trả lời **dạng dòng chảy** (chữ hiện dần, không đợi cả câu), không bị cắt; lịch sử hiện lại sau tải trang.
4. MƯỢT: đo thời gian tải trang đầu và chuyển trang (báo số), không lỗi console/server, 390px và 1440px đều ổn, không tràn ngang.
5. Web cũ onthi.thayvinhtoan.vn vẫn chạy bình thường (không đụng, không chuyển hướng).
6. Không có secret/mật khẩu/dữ liệu học viên trong repo hay trong chat (chạy `scripts/scan-secrets.sh`).

## Báo cáo cuối (tiếng Việt, ngắn)
- Đã làm / đã kiểm (lệnh, số đo, ảnh) / chưa kiểm.
- Bảng ĐẠT / KHÔNG ĐẠT cho 7 điều kiện trên.
- Việc người dùng còn phải làm (từng dòng, tên biến, bản ghi DNS).
- Các sửa đổi migration `0001` nếu có.
- Cách quay lại: trỏ DNS về trạng thái cũ; web cũ vẫn chạy; muốn bỏ AI nội bộ thì đặt `THAY_VINH_AI_ENABLED=false`.

## Luật cứng
Không đưa secret/token/mật khẩu/dữ liệu học viên vào repo hoặc chat. Khóa chỉ nhập vào panel/.env của host, không qua chat Claude hay GitHub issue. Không tự cấp quyền cho người ngoài. Không xóa project Vercel/Supabase cũ. Điều không kiểm được ghi "CHƯA XÁC MINH", không bịa.
