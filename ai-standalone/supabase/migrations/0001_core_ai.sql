-- Bảng lõi Thầy Vinh AI. Trong CRM các bảng này KHÔNG có file migration trong repo
-- (chỉ tồn tại trên DB đang chạy), nên định nghĩa dưới đây được SUY RA từ các cột mà
-- mã nguồn đọc/ghi. Phải đối chiếu lại trước khi chạy trên project thật.
-- Phụ thuộc: bảng elearning_profiles / elearning_enrollments / elearning_lessons /
-- elearning_progress của web ôn thi (supabase/schema.sql trong repo web).

alter table public.elearning_profiles add column if not exists math_level text
  check (math_level is null or math_level in ('foundation','average','good','advanced'));

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.elearning_profiles(id) on delete cascade,
  title text not null default 'Hỏi Thầy Vinh AI' check (length(title) between 1 and 120),
  current_grade integer check (current_grade is null or current_grade between 1 and 12),
  course_id text not null,
  lesson_id text,
  answer_mode text not null default 'guided' check (answer_mode in ('guided','direct')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_conversations_user_recent_idx on public.ai_conversations(user_id, last_message_at desc);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references public.elearning_profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  input_kind text not null default 'text' check (input_kind in ('text','image','voice','realtime')),
  content text not null default '',
  model text,
  request_id text not null check (length(request_id) between 12 and 160),
  citations jsonb not null default '[]'::jsonb,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  moderation jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- Chống gửi lặp: mỗi request_id chỉ 1 câu hỏi + 1 câu trả lời (mã dựa vào lỗi 23505).
  unique (user_id, request_id, role)
);
create index if not exists ai_messages_conversation_idx on public.ai_messages(conversation_id, created_at);
create index if not exists ai_messages_rate_idx on public.ai_messages(user_id, role, created_at desc);

create table if not exists public.ai_learning_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.elearning_profiles(id) on delete cascade,
  topic text not null,
  mastery text,
  common_mistakes text,
  goal text,
  explanation_preference text,
  updated_at timestamptz not null default now()
);
create index if not exists ai_learning_memory_user_idx on public.ai_learning_memory(user_id, updated_at desc);

create table if not exists public.ai_guardian_consents (
  user_id uuid primary key references public.elearning_profiles(id) on delete cascade,
  date_of_birth date,
  guardian_email text,
  guardian_zalo_id text,
  guardian_email_hash text,
  guardian_zalo_hash text,
  guardian_email_verified_at timestamptz,
  guardian_zalo_verified_at timestamptz,
  consented_at timestamptz,
  status text not null default 'pending' check (status in ('pending','age_verified','verified','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Dùng khi bật File Search (THAY_VINH_AI_VECTOR_STORE_ID). Không bật thì bảng để trống.
create table if not exists public.ai_knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  version text not null default '1',
  course_ids text[] not null default '{}',
  lesson_ids text[] not null default '{}',
  openai_file_id text unique,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_safety_incidents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.elearning_profiles(id) on delete cascade,
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  category text not null,
  severity text not null check (severity in ('high','critical')),
  minimal_context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- Hàng đợi cảnh báo phụ huynh. Gói này chỉ ghi, KHÔNG tự gửi.
create table if not exists public.ai_safety_alerts (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.ai_safety_incidents(id) on delete cascade,
  channel text not null check (channel in ('email','zalo')),
  destination text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed','cancelled')),
  created_at timestamptz not null default now()
);

-- Toàn bộ truy cập đi qua route server (service_role). Học sinh không đọc/ghi trực tiếp.
do $$ declare t text; begin
  foreach t in array array['ai_conversations','ai_messages','ai_learning_memory','ai_guardian_consents','ai_knowledge_sources','ai_safety_incidents','ai_safety_alerts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Bucket riêng tư cho đề/học liệu/ảnh đại diện giáo án (trùng tên BUCKET trong src/app/admin/ai/actions.ts của web).
insert into storage.buckets (id, name, public) values ('thay-vinh__ai-knowledge', 'thay-vinh__ai-knowledge', false)
on conflict (id) do nothing;
