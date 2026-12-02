-- Tách từ CRM (teaching_agents.sql). Schema đích: public của Supabase RIÊNG của thầy. Chỉ schema, không dữ liệu.
-- Teaching configuration is server-only. Student access is checked by verified portal membership.
create table if not exists public.ai_teaching_agents (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 120),
 description text not null default '', greeting text not null default '', instructions text not null default '',
 status text not null default 'draft' check (status in ('draft','published','archived')),
 free_access boolean not null default true, required_course_ids text[] not null default '{}',
 normal_limit integer check(normal_limit between 1 and 100000), pro_limit integer check(pro_limit between 1 and 100000),
 cycle text not null default 'day' check(cycle in ('day','week','month')),
 reset_hour integer not null default 0 check(reset_hour between 0 and 23),
 conversation_limit integer check(conversation_limit between 1 and 10000),
 off_topic_limit integer check(off_topic_limit between 1 and 100),
 allow_general_knowledge boolean not null default true,
 created_by uuid not null references public.elearning_profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.ai_practice_documents (
 id uuid primary key default gen_random_uuid(), agent_id uuid not null references public.ai_teaching_agents(id),
 title text not null check(length(title) between 1 and 180), grade integer check(grade between 1 and 12),
 content text not null default '' check(length(content)<=40000),
 storage_path text, mime_type text check(mime_type in ('application/pdf','image/png','image/jpeg','image/webp')),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.ai_agent_grants (
 agent_id uuid not null references public.ai_teaching_agents(id),
 user_id uuid not null references public.elearning_profiles(id),
 tier text not null default 'standard' check(tier in ('standard','pro')),
 active boolean not null default true, expires_at timestamptz,
 updated_at timestamptz not null default now(), primary key(agent_id,user_id)
);
create table if not exists public.ai_agent_requests (
 id uuid primary key default gen_random_uuid(), agent_id uuid not null references public.ai_teaching_agents(id),
 user_id uuid not null references public.elearning_profiles(id),
 conversation_id uuid not null references public.ai_conversations(id),
 request_key text not null check(length(request_key) between 12 and 160),
 state text not null default 'pending' check(state in ('pending','completed','failed','off_topic')),
 input_tokens integer not null default 0, output_tokens integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id,request_key)
);
alter table public.ai_conversations add column if not exists teaching_agent_id uuid references public.ai_teaching_agents(id);
alter table public.ai_conversations add column if not exists practice_document_id uuid references public.ai_practice_documents(id);
create index if not exists ai_agent_requests_quota_idx on public.ai_agent_requests(user_id,agent_id,created_at desc);
create index if not exists ai_agent_requests_conversation_idx on public.ai_agent_requests(conversation_id,state);
create index if not exists ai_practice_agent_idx on public.ai_practice_documents(agent_id,status,created_at desc);
alter table public.ai_teaching_agents enable row level security;
alter table public.ai_practice_documents enable row level security;
alter table public.ai_agent_grants enable row level security;
alter table public.ai_agent_requests enable row level security;
revoke all on public.ai_teaching_agents,public.ai_practice_documents,public.ai_agent_grants,public.ai_agent_requests from anon,authenticated;
grant all on public.ai_teaching_agents,public.ai_practice_documents,public.ai_agent_grants,public.ai_agent_requests to service_role;

create or replace function public.ai_agent_cycle_start(p_cycle text,p_hour int,p_now timestamptz default now()) returns timestamptz
language sql stable set search_path='' as $$
 select (date_trunc(case when p_cycle='week' then 'week' when p_cycle='month' then 'month' else 'day' end,
 (p_now at time zone 'Asia/Ho_Chi_Minh')-make_interval(hours=>p_hour))+make_interval(hours=>p_hour)) at time zone 'Asia/Ho_Chi_Minh';
$$;
create or replace function public.ai_reserve_agent_turn(p_user_id uuid,p_agent_id uuid,p_conversation_id uuid,p_request_key text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a public.ai_teaching_agents; g public.ai_agent_grants;
 v_pro boolean:=false; v_role text; v_paid boolean:=false; v_limit int; v_start timestamptz; v_used int; v_thread int; v_offtopic int;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text||':'||p_agent_id::text,0));
 select role into v_role from public.elearning_profiles where id=p_user_id and tenant_key='thay-vinh-toan' and status='active';
 if not found then raise exception 'agent_access_denied'; end if;
 select * into a from public.ai_teaching_agents where id=p_agent_id and status='published';
 if not found then raise exception 'agent_access_denied'; end if;
 select * into g from public.ai_agent_grants where agent_id=p_agent_id and user_id=p_user_id and active and (expires_at is null or expires_at>now());
 select exists(select 1 from public.elearning_enrollments e where e.user_id=p_user_id and e.status='active' and e.access_starts_at<=now() and (e.access_expires_at is null or e.access_expires_at>now()) and e.course_id=any(a.required_course_ids)) into v_paid;
 if not a.free_access and g.user_id is null and not v_paid and v_role<>'admin' then raise exception 'agent_access_denied'; end if;
 if not exists(select 1 from public.ai_conversations where id=p_conversation_id and user_id=p_user_id and teaching_agent_id=p_agent_id) then raise exception 'agent_conversation_mismatch'; end if;
 if exists(select 1 from public.ai_agent_requests where user_id=p_user_id and request_key=p_request_key) then raise exception 'agent_duplicate_request'; end if;
 v_pro:=v_role='admin' or coalesce(g.tier='pro',false) or v_paid;
 v_limit:=case when v_pro then a.pro_limit else a.normal_limit end;
 v_start:=public.ai_agent_cycle_start(a.cycle,a.reset_hour);
 select count(*) filter(where created_at>=v_start),count(*) filter(where conversation_id=p_conversation_id),count(*) filter(where state='off_topic' and created_at>=v_start)
 into v_used,v_thread,v_offtopic from public.ai_agent_requests
 where user_id=p_user_id and agent_id=p_agent_id and (state in ('completed','off_topic') or (state='pending' and created_at>now()-interval '3 minutes'));
 if a.off_topic_limit is not null and v_offtopic>=a.off_topic_limit then raise exception 'agent_off_topic_limited'; end if;
 if v_limit is not null and v_used>=v_limit then raise exception 'agent_cycle_limited'; end if;
 if a.conversation_limit is not null and v_thread>=a.conversation_limit then raise exception 'agent_conversation_limited'; end if;
 insert into public.ai_agent_requests(agent_id,user_id,conversation_id,request_key) values(p_agent_id,p_user_id,p_conversation_id,p_request_key);
 return jsonb_build_object('used',v_used+1,'limit',v_limit,'conversationUsed',v_thread+1,'conversationLimit',a.conversation_limit,'cycleStart',v_start,'tier',case when v_pro then 'pro' else 'standard' end);
end; $$;
revoke all on function public.ai_agent_cycle_start(text,int,timestamptz) from public,anon,authenticated;
revoke all on function public.ai_reserve_agent_turn(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ai_agent_cycle_start(text,int,timestamptz),public.ai_reserve_agent_turn(uuid,uuid,uuid,text) to service_role;
