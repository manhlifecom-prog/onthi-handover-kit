-- Tách từ CRM (practice_materials.sql). Schema đích: public của Supabase RIÊNG của thầy. Chỉ schema, không dữ liệu.
alter table public.ai_practice_documents add column if not exists kind text not null default 'exam' check(kind in ('exam','reference'));
alter table public.ai_teaching_agents add column if not exists away_warning_seconds integer not null default 0 check(away_warning_seconds between 0 and 3600);
alter table public.ai_teaching_agents add column if not exists away_warning_text text not null default 'Con hãy quay lại phần học để tiếp tục nhé.';
alter table public.ai_teaching_agents add column if not exists thinking_seconds integer not null default 0 check(thinking_seconds between 0 and 3600);
alter table public.ai_teaching_agents add column if not exists extension_seconds integer not null default 30 check(extension_seconds between 5 and 3600);
alter table public.ai_teaching_agents add column if not exists max_extensions integer not null default 3 check(max_extensions between 0 and 100);
create index if not exists ai_practice_documents_text_idx on public.ai_practice_documents using gin(to_tsvector('simple',content)) where status='published' and kind='reference';
create table if not exists public.ai_practice_events (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.elearning_profiles(id),
 conversation_id uuid not null references public.ai_conversations(id),
 kind text not null check(kind in ('away','thinking_expired','thinking_extended')),
 seconds integer not null default 0 check(seconds between 0 and 86400), created_at timestamptz not null default now()
);
create index if not exists ai_practice_events_recent_idx on public.ai_practice_events(conversation_id,created_at desc);
alter table public.ai_practice_events enable row level security;
revoke all on public.ai_practice_events from anon,authenticated;
grant all on public.ai_practice_events to service_role;
create or replace function public.ai_search_agent_material(p_agent_id uuid,p_question text) returns table(id uuid,title text,excerpt text)
language sql stable security invoker set search_path='' as $$
 with q as (select websearch_to_tsquery('simple',array_to_string(tsvector_to_array(to_tsvector('simple',left(p_question,1000))),' OR ')) as terms)
 select d.id,d.title,left(ts_headline('simple',d.content,q.terms,'MaxFragments=2,MaxWords=240,MinWords=30,StartSel=,StopSel='),4000)
 from public.ai_practice_documents d cross join q
 where d.agent_id=p_agent_id and d.kind='reference' and d.status='published' and to_tsvector('simple',d.content)@@q.terms
 order by ts_rank(to_tsvector('simple',d.content),q.terms) desc,d.id limit 4;
$$;
revoke all on function public.ai_search_agent_material(uuid,text) from public,anon,authenticated;
grant execute on function public.ai_search_agent_material(uuid,text) to service_role;
