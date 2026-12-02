# DNS/SSL cho thayvinh.vn

Không đoán IP. Giá trị lấy từ trang "gắn tên miền" của host đích. Trước khi sửa: chụp lại toàn bộ bản ghi hiện có, KHÔNG xóa MX/TXT (email).

| Trường hợp | Bản ghi mẫu | Giá trị lấy từ |
|---|---|---|
| Mắt Bão Vibe Host (gốc) | `@  A  <IP máy chủ do Mắt Bão cấp>` | Panel Vibe Host [CHƯA XÁC MINH] |
| Mắt Bão Vibe Host (www) | `www  CNAME  thayvinh.vn` | — |
| Phương án B1 Vercel | `@  A  <IP Vercel hiển thị khi thêm domain>`, `www  CNAME  <giá trị Vercel hiển thị>` | Vercel → Project → Domains |
| Xác minh sở hữu (nếu host yêu cầu) | `TXT` theo hướng dẫn host | Host |

Các bước:
1. Trước khi trỏ thật: hạ TTL = 300 (hoặc thử trước ở domain tạm của host).
2. Bật SSL (Let's Encrypt/AutoSSL) cho cả `thayvinh.vn` và `www.thayvinh.vn`; kiểm `curl -I https://thayvinh.vn/hoc/login` trả 200/3xx, chứng chỉ đúng tên.
3. Ép HTTPS; `www` → gốc. Không đặt CDN cache cho `/hoc/api/*`.
4. Rollback: trả bản ghi `@`/`www` về giá trị đã chụp ở bước đầu; hệ cũ `onthi.thayvinhtoan.vn` không phụ thuộc các bản ghi này.
