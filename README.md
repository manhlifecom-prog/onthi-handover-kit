# Bộ chuyển giao onthi → thayvinh.vn

Mục đích: đưa web học viên đang chạy ở `https://onthi.thayvinhtoan.vn/hoc` (Next.js, Vercel, Supabase dùng chung) sang
`https://thayvinh.vn` trên hosting **Mắt Bão Vibe Host của Thầy Vinh** và **Supabase riêng của thầy**, có kiểm đếm dữ liệu và đường lui.

Bộ này **chỉ có tài liệu, cấu hình mẫu và script kiểm chỉ-đọc**. Không có mã nguồn web, không có khóa, không có dữ liệu học viên.
Mã nguồn nằm ở repo `manhlifecom-prog/vercel-elearning` (public) (xem PLAN.md mục 2).

## Cách dùng (3 dòng)
1. Mở Claude Code, dán link repo GitHub của bộ này.
2. Gõ: `triển khai theo PROMPT-TRIEN-KHAI`
3. Trả lời các câu Claude hỏi, duyệt từng điểm DỪNG.

## Cấu trúc
| Tệp | Nội dung |
|---|---|
| `SKILL.md` | Skill: khi nào dùng, quy trình, luật cứng |
| `PLAN.md` | Kế hoạch đầy đủ: nguồn, kiến trúc đọc từ mã thật, Mắt Bão, Supabase, DNS, dữ liệu, cắt chuyển, rollback, GO/NO-GO, QA |
| `PROMPT-TRIEN-KHAI.md` | Prompt dán vào Claude để thực hiện |
| `config/.env.example` | Tên biến môi trường (không giá trị) |
| `config/supabase-auth-urls.md` | Site URL, redirect URL, Google provider |
| `config/dns-thayvinh-vn.md` | Mẫu bản ghi DNS (giá trị lấy từ nhà cung cấp) |
| `scripts/check-host.sh` | Kiểm Node/npm/curl/ghi file trên máy chủ đích (chỉ đọc + thư mục tạm) |
| `scripts/verify-env.mjs` | So `.env` với `.env.example`, không in giá trị |
| `scripts/count-tables.sql` | Đếm hàng các bảng trước/sau chuyển (chỉ SELECT) |
| `scripts/scan-secrets.sh` | Quét bộ kit tìm khóa/email/SĐT trước khi commit |

## Cảnh báo bảo mật
- Repo này đang PUBLIC (Chủ tịch duyệt 02/12). Không commit `.env`, bản dump SQL, CSV, ảnh chụp có dữ liệu học viên.
- Khóa (Supabase service_role, R2, SePay, mật khẩu cookie) chỉ nhập vào bảng biến môi trường của host, không dán vào chat công khai, không ghi vào repo.
- `auth.users` (mật khẩu băm) chỉ chuyển bằng kênh hợp pháp (dump trực tiếp DB→DB do chủ dữ liệu làm), không qua repo.
- Chạy `scripts/scan-secrets.sh` trước mỗi commit.
