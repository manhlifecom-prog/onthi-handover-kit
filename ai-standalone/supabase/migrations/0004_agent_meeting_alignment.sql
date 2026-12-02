-- Tách từ CRM (agent_meeting_alignment.sql). Schema đích: public của Supabase RIÊNG của thầy. Chỉ schema, không dữ liệu.
create table if not exists public.ai_material_folders (
 id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 1 and 180),
 created_by uuid not null references public.elearning_profiles(id), created_at timestamptz not null default now()
);
alter table public.ai_material_folders enable row level security;
revoke all on public.ai_material_folders from anon,authenticated;
grant all on public.ai_material_folders to service_role;
alter table public.ai_teaching_agents
 add column if not exists material_folder_id uuid references public.ai_material_folders(id),
 add column if not exists avatar_path text,
 add column if not exists cycle_enabled boolean not null default true,
 add column if not exists conversation_enabled boolean not null default true,
 add column if not exists away_enabled boolean not null default false,
 add column if not exists thinking_enabled boolean not null default false,
 add column if not exists practice_enabled boolean not null default true,
 add column if not exists reset_minute integer not null default 0 check(reset_minute between 0 and 59),
 add column if not exists reset_weekday integer not null default 1 check(reset_weekday between 1 and 7),
 add column if not exists reset_monthday integer not null default 1 check(reset_monthday between 1 and 31),
 add column if not exists reset_month integer not null default 1 check(reset_month between 1 and 12),
 add column if not exists quota_display_text text not null default 'Lượt hỏi còn lại: {number}',
 add column if not exists cycle_exhausted_text text not null default 'Con đã dùng hết lượt trong chu kỳ này. Hãy quay lại khi hạn mức được đặt lại.',
 add column if not exists conversation_exhausted_text text not null default 'Con đã dùng hết lượt trong cuộc trò chuyện này. Hãy bấm Làm mới để học tiếp.',
 add column if not exists thinking_expired_text text not null default 'Em đã hết thời gian suy nghĩ và mất 1 lượt gia hạn; hãy trả lời ngay nhé!';
alter table public.ai_teaching_agents drop constraint if exists ai_teaching_agents_cycle_check;
alter table public.ai_teaching_agents add constraint ai_teaching_agents_cycle_check check(cycle in ('minute','hour','day','week','month','year'));
update public.ai_teaching_agents set away_enabled=away_warning_seconds>0,thinking_enabled=thinking_seconds>0;
alter table public.ai_practice_documents add column if not exists folder_id uuid references public.ai_material_folders(id);
-- Preserve existing materials by assigning one independent library to each existing agent.
insert into public.ai_material_folders(id,name,created_by)
 select id,name,created_by from public.ai_teaching_agents where material_folder_id is null on conflict(id) do nothing;
update public.ai_teaching_agents set material_folder_id=id where material_folder_id is null;
update public.ai_practice_documents d set folder_id=a.material_folder_id from public.ai_teaching_agents a where a.id=d.agent_id and d.folder_id is null;
create index if not exists ai_practice_folder_idx on public.ai_practice_documents(folder_id,status,kind);
alter table public.ai_practice_events add column if not exists content text not null default '';
alter table public.ai_practice_events add column if not exists event_key text;
create unique index if not exists ai_practice_events_idempotency_idx on public.ai_practice_events(user_id,event_key) where event_key is not null;

create or replace function public.ai_agent_cycle_window(p_agent_id uuid,p_now timestamptz default now()) returns table(starts_at timestamptz,ends_at timestamptz)
language plpgsql stable security invoker set search_path='' as $$
declare a public.ai_teaching_agents; n timestamp:=p_now at time zone 'Asia/Ho_Chi_Minh'; s timestamp; e timestamp; b date; nb date; t interval;
begin
 select * into a from public.ai_teaching_agents where id=p_agent_id;
 if not found then raise exception 'agent_not_found';end if;
 t:=make_interval(hours=>a.reset_hour,mins=>a.reset_minute);
 case a.cycle
 when 'minute' then s:=date_trunc('minute',n);e:=s+interval '1 minute';
 when 'hour' then s:=date_trunc('hour',n-make_interval(mins=>a.reset_minute))+make_interval(mins=>a.reset_minute);e:=s+interval '1 hour';
 when 'day' then s:=date_trunc('day',n-t)+t;e:=s+interval '1 day';
 when 'week' then s:=date_trunc('week',n)+(a.reset_weekday-1)*interval '1 day'+t;if s>n then s:=s-interval '7 days';end if;e:=s+interval '7 days';
 when 'month' then
 b:=date_trunc('month',n)::date;
 s:=b+(least(a.reset_monthday,extract(day from b+interval '1 month -1 day')::int)-1)*interval '1 day'+t;
 if s>n then b:=(b-interval '1 month')::date;s:=b+(least(a.reset_monthday,extract(day from b+interval '1 month -1 day')::int)-1)*interval '1 day'+t;end if;
 nb:=(b+interval '1 month')::date;e:=nb+(least(a.reset_monthday,extract(day from nb+interval '1 month -1 day')::int)-1)*interval '1 day'+t;
 when 'year' then
 b:=make_date(extract(year from n)::int,a.reset_month,1);
 s:=b+(least(a.reset_monthday,extract(day from b+interval '1 month -1 day')::int)-1)*interval '1 day'+t;
 if s>n then b:=(b-interval '1 year')::date;s:=b+(least(a.reset_monthday,extract(day from b+interval '1 month -1 day')::int)-1)*interval '1 day'+t;end if;
 nb:=(b+interval '1 year')::date;e:=nb+(least(a.reset_monthday,extract(day from nb+interval '1 month -1 day')::int)-1)*interval '1 day'+t;
 end case;
 return query select s at time zone 'Asia/Ho_Chi_Minh',e at time zone 'Asia/Ho_Chi_Minh';
end $$;
revoke all on function public.ai_agent_cycle_window(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.ai_agent_cycle_window(uuid,timestamptz) to service_role;

create or replace function public.ai_search_agent_material(p_agent_id uuid,p_question text) returns table(id uuid,title text,excerpt text)
language sql stable security invoker set search_path='' as $$
 with a as(select material_folder_id from public.ai_teaching_agents where id=p_agent_id),
 q as (select websearch_to_tsquery('simple',array_to_string(tsvector_to_array(to_tsvector('simple',left(p_question,1000))),' OR ')) as terms)
 select d.id,d.title,left(ts_headline('simple',d.content,q.terms,'MaxFragments=2,MaxWords=240,MinWords=30,StartSel=,StopSel='),4000)
 from public.ai_practice_documents d cross join q cross join a
 where (d.folder_id=a.material_folder_id or (a.material_folder_id is null and d.agent_id=p_agent_id)) and d.kind='reference' and d.status='published' and to_tsvector('simple',d.content)@@q.terms
 order by ts_rank(to_tsvector('simple',d.content),q.terms) desc,d.id limit 4;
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
 v_limit:=case when not a.cycle_enabled then null when v_pro then a.pro_limit else a.normal_limit end;
 select starts_at into v_start from public.ai_agent_cycle_window(a.id);
 select count(*) filter(where created_at>=v_start),count(*) filter(where conversation_id=p_conversation_id),count(*) filter(where state='off_topic' and created_at>=v_start)
 into v_used,v_thread,v_offtopic from public.ai_agent_requests
 where user_id=p_user_id and agent_id=p_agent_id and (state in ('completed','off_topic') or (state='pending' and created_at>now()-interval '3 minutes'));
 if a.off_topic_limit is not null and v_offtopic>=a.off_topic_limit then raise exception 'agent_off_topic_limited'; end if;
 if v_limit is not null and v_used>=v_limit then raise exception 'agent_cycle_limited'; end if;
 if a.conversation_enabled and a.conversation_limit is not null and v_thread>=a.conversation_limit then raise exception 'agent_conversation_limited'; end if;
 insert into public.ai_agent_requests(agent_id,user_id,conversation_id,request_key) values(p_agent_id,p_user_id,p_conversation_id,p_request_key);
 return jsonb_build_object('used',v_used+1,'limit',v_limit,'conversationUsed',v_thread+1,'conversationLimit',a.conversation_limit,'cycleStart',v_start,'tier',case when v_pro then 'pro' else 'standard' end);
end; $$;
revoke all on function public.ai_agent_cycle_start(text,int,timestamptz) from public,anon,authenticated;
revoke all on function public.ai_reserve_agent_turn(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ai_agent_cycle_start(text,int,timestamptz),public.ai_reserve_agent_turn(uuid,uuid,uuid,text) to service_role;
