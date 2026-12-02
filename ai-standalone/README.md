# Thầy Vinh AI — bản chạy độc lập cho web ôn thi

> Bản trong kit chuyển giao: chép từ gói tách `ec6296b` (không kèm lịch sử git), thêm `0010_practice_duration.sql` (cột `practice_seconds` mà quản trị AI và chat dùng nhưng 0001–0009 chưa tạo). Thứ tự ghép đầy đủ: xem `../PROMPT-TRIEN-KHAI.md` bước 1 và 5.

Gói này đưa phần "chat AI" của web ôn thi về chạy ngay trong web (Next.js route handler),
không còn gọi sang CRM. Web dùng Supabase và khóa OpenAI của chính thầy.

## Trong gói có gì

| Thư mục / tệp | Nội dung |
|---|---|
| `src/ai/handlers.ts` | Bộ điều phối 10 đường `/api/ai/*`: bootstrap, consent, conversations, conversations/:id, messages, practice-events, teaching-agents, teaching-agents/:id/documents, teaching-agents/:id/usage, practice-documents/:id |
| `src/ai/core.ts` | Xác thực token Supabase của học sinh, hồ sơ, ghi danh, điều kiện tuổi (ZDR), công tắc tổng |
| `src/ai/openai.ts` | Gọi OpenAI Responses + Moderation, kiểm an toàn đầu vào/đầu ra, phát câu trả lời dạng stream |
| `src/ai/teaching-agents.ts` | Giáo án AI, kho đề, tra học liệu (tìm toàn văn Postgres), hạn mức lượt hỏi |
| `src/ai/billing.ts` | Tính chi phí theo token và giữ chỗ ngân sách AI (mặc định tắt) |
| `src/ai/policy.ts`, `history.ts`, `stream.ts` | Chỉ dẫn giáo án, cắt lịch sử hội thoại, luồng SSE |
| `supabase/migrations/0001…0010` | Bảng/hàm AI (chỉ cấu trúc, không dữ liệu) |
| `examples/route.ts` | Route catch-all mới cho web, thay proxy |
| `env.example` | Tên biến môi trường cần đặt |
| `tests/`, `scripts/scan-secrets.sh` | Kiểm thử và quét bí mật |

## Cách ghép vào web ôn thi

1. Chép `src/ai/*.ts` vào `src/lib/thay-vinh-ai/` của web. Web chưa bật `allowImportingTsExtensions`
   nên bỏ đuôi `.ts` trong các dòng import khi chép:
   `sed -i '' -E 's#(from "\./[a-z-]+)\.ts"#\1"#; s#(from '"'"'\./[a-z-]+)\.ts'"'"'#\1'"'"'#' src/lib/thay-vinh-ai/*.ts`
2. Thay toàn bộ `src/app/api/ai/[...path]/route.ts` bằng `examples/route.ts`. Giao diện chat không phải
   sửa vì đường dẫn `/hoc/api/ai/*` và dạng dữ liệu trả về giữ nguyên.
3. Đặt biến môi trường theo `env.example` trên host của web (panel/.env). Xóa `CRM_API_ORIGIN`.
   Để `THAY_VINH_AI_ENABLED=false` cho tới khi kiểm xong, rồi mới bật `true`.
4. Chạy migration trên Supabase của thầy theo thứ tự `0001` → `0010`, SAU `supabase/schema.sql` của web
   (vì AI dựa vào `elearning_profiles`, `elearning_enrollments`, `elearning_lessons`, `elearning_progress`).
5. Vào `/hoc/admin/ai` của web tạo giáo án và tải đề/học liệu (trang này đã có sẵn trong web).
   Muốn có trợ lý mặc định "Thầy Vinh AI" thì cần ít nhất một tài khoản `role='admin'`, `status='active'` trước khi chạy `0008` (chạy lại `0008` sau khi tạo admin).

## Lưu ý

- `0001_core_ai.sql` được suy ra từ cột mà mã đọc/ghi, vì CRM không lưu migration cho các bảng
  `ai_conversations`, `ai_messages`, `ai_guardian_consents`, `ai_learning_memory`, `ai_knowledge_sources`,
  `ai_safety_*`. Cần chạy thử trên bản Supabase nháp trước khi chạy trên bản thật.
- Ngân sách AI (`0006`) mặc định tắt: AI trả lời không giới hạn ví, chỉ bị chặn bởi hạn mức từng giáo án.
  Phần nạp ví bằng chuyển khoản của CRM đã bỏ. Trang `/hoc/admin/billing` của web đang dùng bảng thanh toán
  đó nên phải ẩn hoặc viết lại theo tài khoản của thầy.
- Sự cố an toàn chỉ được GHI vào `ai_safety_incidents` / `ai_safety_alerts`. Gói này không tự gửi email hay Zalo.
- Bảng giá trong `billing.ts` theo model `gpt-6-luna`. Đổi model thì cập nhật bảng giá.

## Kiểm thử

```
npm test        # 12 ca: chặn đường lạ, 401, 405, công tắc tổng, tuổi/ZDR, quyền khóa, ảnh, chi phí, lịch sử, gọi thẳng OpenAI, migration sạch, quét bí mật
npm run scan    # phải ra SCAN: PASS trước khi đưa lên repo public
```

Chạy test cần `@supabase/supabase-js` trong `node_modules` (cài bằng `npm i @supabase/supabase-js`).
