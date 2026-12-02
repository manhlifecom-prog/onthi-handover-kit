---
name: onthi-chuyen-giao-thayvinh-vn
description: Nhân bản web học viên onthi (Next.js 16 + Supabase, giao diện cũ 9a28a16) ra thayvinh.vn/hoc trên hosting Mắt Bão Vibe Host, Supabase và khóa OpenAI riêng của Thầy Vinh; phạm vi đăng nhập + chat AI + quản trị AI, AI chạy trong web (ai-standalone). Dùng khi được dán link repo bộ chuyển giao này hoặc được yêu cầu "triển khai theo PROMPT-TRIEN-KHAI". Không dùng để sửa giao diện hay deploy lên Vercel hiện tại.
---

# Skill: chuyển giao onthi sang thayvinh.vn

> CHẾ ĐỘ HIỆN HÀNH: `PROMPT-TRIEN-KHAI.md` ghi đè mọi điểm DỪNG và câu hỏi trong file này và PLAN. Làm theo PROMPT (chế độ tự làm, phương án A: AI chạy trong web bằng `ai-standalone/`, không phụ thuộc CRM). Quy trình dưới đây chỉ là tham khảo cho bản chuyển đầy đủ.

## Khi nào dùng
- Có người dán link repo bộ kit này và nói "triển khai theo PROMPT-TRIEN-KHAI".
- Cần chuẩn bị/kiểm tra từng phần: host Mắt Bão, Supabase mới, DNS, chuyển dữ liệu, cắt chuyển.

## Quy trình (tóm tắt; chi tiết ở PLAN.md)
1. Đọc README, PLAN, PROMPT-TRIEN-KHAI. Ghi lại những gì CHƯA XÁC MINH.
2. Thông tin còn thiếu: chỉ hỏi theo 5 trường hợp DỪNG của PROMPT. Không đoán.
3. Kiểm host Mắt Bão (PLAN mục 4) bằng `scripts/check-host.sh` và thử nghiệm bắt buộc. Không đạt → phương án B.
4. Lấy mã nguồn đúng commit (PLAN mục 2), sửa phần gắn cứng domain (PLAN mục 3.6) trên nhánh riêng, build/test.
5. Dựng Supabase mới: chạy migrations theo thứ tự, kiểm RLS/bucket/Auth URL. **DỪNG xin duyệt** trước khi chạy.
6. Deploy bản thử lên host đích ở domain tạm/subdomain thử. **DỪNG xin duyệt** trước khi deploy.
7. Chuyển dữ liệu thử, đếm trước/sau bằng `scripts/count-tables.sql`. **DỪNG xin duyệt** trước khi ghi dữ liệu thật.
8. QA theo checklist (PLAN mục 10) bằng tài khoản test.
9. Cắt chuyển: đóng băng ghi ngắn, đồng bộ phần chênh, đếm lại, đổi DNS thayvinh.vn. **DỪNG xin duyệt** GO/NO-GO.
10. Theo dõi, giữ hệ thống cũ chạy tối thiểu 14 ngày, rollback theo PLAN mục 9 nếu cần.

## Luật cứng
- Không đưa secret/token/key/mật khẩu, email/SĐT/tên học viên, dump DB, CSV vào repo hay vào chat. `verify-env.mjs` chỉ in tên biến.
- Repo kit và repo mã nguồn hiện để PUBLIC (Chủ tịch duyệt 02/12): tuyệt đối không commit secret hay dữ liệu học viên.
- Không tự cấp quyền cho bên ngoài (không mời thành viên, không tạo OAuth app, không thêm SSH key người lạ) khi chưa có lời chủ tài khoản.
- Không chuyển production (đổi DNS thayvinh.vn, tắt hệ cũ, chuyển auth.users) khi chưa đủ cấu hình đích và chưa có GO.
- Giữ hệ thống cũ `onthi.thayvinhtoan.vn` chạy suốt quá trình; không xóa project Vercel/Supabase cũ.
- Mọi hành động không đảo ngược (migration lên DB thật, ghi dữ liệu, deploy, đổi DNS, xóa) phải xin duyệt đúng việc đó.
- Điều gì không kiểm được thì ghi "CHƯA XÁC MINH", không bịa.
- Next.js trong repo nguồn là bản 16.2.9 có thay đổi lớn: đọc `node_modules/next/dist/docs/` trước khi sửa mã (AGENTS.md của repo nguồn).

## Nhật ký chốt
- 02/12/2026: tạo bộ kit.
- 02/12/2026: sửa theo QA độc lập (onthi-handover-qa-20261202); ghép gói AI độc lập, chọn phương án A (AI trong web, bỏ CRM_API_ORIGIN).
