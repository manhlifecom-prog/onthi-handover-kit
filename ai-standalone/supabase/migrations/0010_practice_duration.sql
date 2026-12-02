-- Bổ sung cho gói tách (thêm trong kit 02/12/2026): cột practice_seconds mà trang quản trị AI
-- (src/app/admin/ai/actions.ts) và src/ai/teaching-agents.ts (PUBLIC_FIELDS) đều đọc/ghi,
-- nhưng 0001–0009 chưa tạo. Lấy nguyên định nghĩa từ migration CRM 20261111100000_ai_practice_duration,
-- đổi schema sang public. Thiếu cột này thì tạo giáo viên AI và bootstrap chat đều lỗi "column does not exist".
alter table public.ai_teaching_agents
  add column if not exists practice_seconds integer not null default 600
  check (practice_seconds between 0 and 14400);
