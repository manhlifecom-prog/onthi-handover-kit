-- Đếm hàng trước/sau chuyển. CHỈ SELECT. Chạy trên DB nguồn và DB đích, so từng dòng.
-- Kết quả chỉ chứa tên bảng + số + md5 của danh sách id, không chứa dữ liệu cá nhân.
-- Bảng không tồn tại sẽ báo lỗi: bỏ dòng đó và ghi chú trong báo cáo.
select 'auth.users' as bang, count(*) as so_hang, md5(string_agg(id::text, ',' order by id)) as tong_id from auth.users
union all select 'auth.identities', count(*), md5(string_agg(id::text, ',' order by id)) from auth.identities
union all select 'elearning_profiles', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_profiles
union all select 'elearning_courses', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_courses
union all select 'elearning_sections', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_sections
union all select 'elearning_lessons', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_lessons
union all select 'elearning_video_assets', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_video_assets
union all select 'elearning_enrollments', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_enrollments
union all select 'elearning_progress', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_progress
union all select 'elearning_active_sessions', count(*), null from public.elearning_active_sessions
union all select 'elearning_access_events', count(*), null from public.elearning_access_events
union all select 'elearning_notifications', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_notifications
union all select 'elearning_notification_reads', count(*), null from public.elearning_notification_reads
union all select 'elearning_consultation_requests', count(*), md5(string_agg(id::text, ',' order by id)) from public.elearning_consultation_requests
union all select 'ai_teaching_agents', count(*), md5(string_agg(id::text, ',' order by id)) from public.ai_teaching_agents
union all select 'ai_practice_documents', count(*), md5(string_agg(id::text, ',' order by id)) from public.ai_practice_documents
union all select 'ai_material_folders', count(*), md5(string_agg(id::text, ',' order by id)) from public.ai_material_folders
union all select 'ai_agent_grants', count(*), null from public.ai_agent_grants
union all select 'ai_agent_requests', count(*), null from public.ai_agent_requests
union all select 'ai_billing_payments', count(*), md5(string_agg(id::text, ',' order by id)) from public.ai_billing_payments
union all select 'ai_billing_wallet', count(*), null from public.ai_billing_wallet
union all select 'ai_billing_usage', count(*), null from public.ai_billing_usage
union all select 'ai_billing_settings', count(*), null from public.ai_billing_settings
union all select 'storage:thay-vinh__ai-knowledge', count(*), md5(string_agg(name, ',' order by name)) from storage.objects where bucket_id = 'thay-vinh__ai-knowledge'
order by 1;
-- Kiểm RLS (phải true với mọi bảng trên):
-- select relname, relrowsecurity from pg_class where relnamespace='public'::regnamespace and (relname like 'elearning_%' or relname like 'ai_%') order by 1;
-- Cột id thật của từng bảng: CHƯA XÁC MINH hết; nếu bảng không có cột id, đổi sang khóa chính tương ứng.
