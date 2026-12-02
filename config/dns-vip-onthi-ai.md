# DNS/SSL cho vip.onthi.ai

Không đoán IP. Giá trị lấy từ trang "gắn tên miền" của host đích.

| Trường hợp | Bản ghi mẫu | Giá trị lấy từ |
|---|---|---|
| Mắt Bão Vibe Host | `vip  A  <IP máy chủ do Mắt Bão cấp>` hoặc `vip CNAME <tên host Mắt Bão>` | Panel Vibe Host [CHƯA XÁC MINH] |
| Phương án B1 Vercel | `vip  CNAME  <giá trị Vercel hiển thị khi thêm domain>` | Vercel → Project → Domains |
| Xác minh sở hữu (nếu host yêu cầu) | `TXT` theo hướng dẫn host | Host |

Các bước:
1. 24–48 giờ trước cắt chuyển: tạo bản ghi trỏ tới host thử hoặc hạ TTL = 300.
2. Bật SSL (Let's Encrypt/AutoSSL) trên host; kiểm `curl -I https://vip.onthi.ai/hoc` trả 200/3xx, chứng chỉ đúng tên.
3. Ép HTTPS. Không đặt CDN cache cho `/hoc/api/*`.
4. Rollback: xóa/đổi lại bản ghi `vip`; hệ cũ `onthi.thayvinhtoan.vn` không phụ thuộc bản ghi này.
