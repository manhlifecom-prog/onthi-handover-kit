-- Tách từ CRM (ai_teacher_totals_include_default_tutor.sql). Trang /admin/ai của web ôn thi gọi hàm này.
create or replace function public.ai_teacher_usage_totals(p_since timestamptz default null)
returns table(agent_id uuid,teacher_name text,requests bigint,input_tokens bigint,output_tokens bigint,total_tokens bigint)
language sql stable set search_path='' as $$
with totals as (
select a.id as agent_id,a.name as teacher_name,count(r.id) as requests,coalesce(sum(r.input_tokens),0)::bigint as input_tokens,coalesce(sum(r.output_tokens),0)::bigint as output_tokens
from public.ai_teaching_agents a left join public.ai_agent_requests r on r.agent_id=a.id and r.state in ('completed','off_topic') and (p_since is null or r.created_at>=p_since)
group by a.id,a.name
union all
select null::uuid,'Thầy Vinh AI · Học tự do',count(m.id),coalesce(sum(m.input_tokens),0)::bigint,coalesce(sum(m.output_tokens),0)::bigint
from public.ai_messages m join public.ai_conversations c on c.id=m.conversation_id
where c.teaching_agent_id is null and m.role='assistant' and (p_since is null or m.created_at>=p_since)
)
select t.agent_id,t.teacher_name,t.requests,t.input_tokens,t.output_tokens,t.input_tokens+t.output_tokens from totals t order by t.teacher_name;
$$;
revoke all on function public.ai_teacher_usage_totals(timestamptz) from public,anon,authenticated;
grant execute on function public.ai_teacher_usage_totals(timestamptz) to service_role;
