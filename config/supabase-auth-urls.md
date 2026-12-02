# Cấu hình Auth cho Supabase riêng của thầy

Đặt trong Supabase Dashboard → Authentication → URL Configuration (người có quyền project làm).

| Mục | Giá trị |
|---|---|
| Site URL | `https://vip.onthi.ai` (hoặc `https://vip.onthi.ai/hoc` nếu giữ basePath — chốt theo PLAN 12.6) |
| Redirect URLs | `https://vip.onthi.ai/hoc/auth/callback` |
| | `https://vip.onthi.ai/hoc/**` |
| | domain thử nghiệm của host (thêm khi QA, gỡ sau GO) |

Mã gọi redirect: `membershipUrl("/auth/callback")` trong `src/lib/app-origin.ts` (đăng ký, gửi lại thư, Google). Phải sửa origin gắn cứng trước (PLAN 3.6).

## Provider
- Email/mật khẩu: bật. Xác nhận email: theo cấu hình hệ cũ [CHƯA XÁC MINH].
- Google: bật; Client ID/Secret nhập trong dashboard (không ghi vào repo). Trong Google Cloud Console của client đó thêm Authorized redirect URI: `https://<ref-moi>.supabase.co/auth/v1/callback`.

## Email
- SMTP: nếu hệ cũ dùng SMTP riêng thì cấu hình tương tự cho project mới [CHƯA XÁC MINH].
- Mẫu thư (xác nhận, khôi phục): sao chép từ project cũ; kiểm link dùng `{{ .RedirectTo }}`/Site URL mới.

## Storage
- Bucket `thay-vinh__ai-knowledge`: private. Ghi bằng service role, đọc qua signed URL.
