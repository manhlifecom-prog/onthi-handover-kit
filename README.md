# Bộ chuyển giao onthi → thayvinh.vn

Mục đích: nhân bản riêng web học viên (giao diện cũ, `9a28a16`) ra `https://thayvinh.vn/hoc` trên hosting **Mắt Bão Vibe Host của Thầy Vinh**,
**Supabase riêng của thầy** và **khóa OpenAI của thầy**. Phạm vi AI-only: đăng nhập + chat AI + quản trị AI. Không phụ thuộc CRM.

Bộ này có tài liệu, cấu hình mẫu, script kiểm chỉ-đọc và **gói AI nội bộ `ai-standalone/`** (mã route handler + 10 migration, thay proxy sang CRM).
Không có khóa, không có dữ liệu học viên. Mã web nằm ở repo public `manhlifecom-prog/vercel-elearning`, nhánh `onthi-live-giao-dien-cu-20261202` (`9a28a16`).

## Cách dùng (3 dòng)
1. Mở Claude Code, dán link repo GitHub của bộ này.
2. Gõ: `triển khai theo PROMPT-TRIEN-KHAI`
3. Claude tự làm; chỉ hỏi khi rơi vào 5 trường hợp DỪNG của PROMPT. `PROMPT-TRIEN-KHAI.md` là nguồn ưu tiên, ghi đè SKILL/PLAN.

## Cấu trúc
| Tệp | Nội dung |
|---|---|
| `SKILL.md` | Skill: khi nào dùng, quy trình, luật cứng |
| `PLAN.md` | Tham khảo: nguồn, kiến trúc đọc từ mã thật, phép thử Mắt Bão, rủi ro (mục chuyển dữ liệu/cắt chuyển không áp cho bản AI-only) |
| `PROMPT-TRIEN-KHAI.md` | **Nguồn ưu tiên**: prompt thực hiện (phương án A, chế độ tự làm) |
| `ai-standalone/` | Thầy Vinh AI chạy trong web: `src/ai/*`, `supabase/migrations/0001–0010`, `examples/route.ts`, `env.example`, test |
| `config/.env.example` | Tên biến môi trường (không giá trị) |
| `config/supabase-auth-urls.md` | Site URL, redirect URL, SMTP riêng, mẫu thư OTP |
| `config/dns-thayvinh-vn.md` | Mẫu bản ghi DNS (giá trị lấy từ nhà cung cấp) |
| `scripts/check-host.sh` | Kiểm Node/npm/curl/ghi file trên máy chủ đích (chỉ đọc + thư mục tạm) |
| `scripts/verify-env.mjs` | So `.env` với `.env.example`, không in giá trị |
| `scripts/count-tables.sql` | Đếm hàng (chỉ dùng khi chuyển dữ liệu; bản AI-only không chuyển) |
| `scripts/scan-secrets.sh` | Quét bộ kit tìm khóa/email/SĐT trước khi commit |

## Cảnh báo bảo mật
- Repo này đang PUBLIC (Chủ tịch duyệt 02/12). Không commit `.env`, bản dump SQL, CSV, ảnh chụp có dữ liệu học viên.
- Khóa (Supabase service_role, OpenAI, SMTP, mật khẩu cookie) chỉ nhập vào bảng biến môi trường của host, không dán vào chat công khai, không ghi vào repo.
- Chạy `scripts/scan-secrets.sh` trước mỗi commit.
