# Cấu hình Auth cho Supabase riêng của thầy (bản AI-only)

Đặt trong Supabase Dashboard → Authentication (người có quyền project làm).

| Mục | Giá trị |
|---|---|
| Site URL | `https://thayvinh.vn/hoc` (đã chốt giữ basePath `/hoc`) |
| Redirect URLs | `https://thayvinh.vn/hoc/auth/callback` |
| | `https://thayvinh.vn/hoc/**` |
| | domain thử nghiệm của host (thêm khi QA, gỡ sau khi xong) |

Mã gọi redirect: `membershipUrl("/auth/callback")` trong `src/lib/app-origin.ts`. Phải đổi `TVT_MEMBERSHIP_ORIGIN` sang `https://thayvinh.vn` trước (PROMPT bước 2).

## Provider
- Email/mật khẩu: bật. Xác nhận email: bật.
- Google: **TẮT** (ngoài phạm vi). Route `/hoc/auth/google` ẩn.

## Email (bắt buộc SMTP riêng)
- Bộ gửi mặc định của Supabase chỉ gửi tới email thành viên của project và giới hạn rất thấp → học viên thật không nhận thư. Cấu hình **SMTP riêng** (Authentication → SMTP Settings). Thông tin SMTP do người dùng nhập; chưa có thì dừng hỏi (PROMPT DỪNG 4).
- Thư do Supabase Auth gửi: `signUp` (đăng ký), `auth.resend` (gửi lại xác nhận), `resetPasswordForEmail` (quên mật khẩu).
- Quên mật khẩu là **mã OTP**: mẫu "Reset Password" phải chứa `{{ .Token }}` (web kiểm bằng `verifyOtp` loại `recovery`). Mẫu "Confirm signup" giữ link `{{ .ConfirmationURL }}` trỏ về Site URL mới.

## Storage
- Bucket `thay-vinh__ai-knowledge`: private, tạo bởi `ai-standalone/supabase/migrations/0001_core_ai.sql`. Ghi bằng service role, đọc qua signed URL.
