-- Tách từ CRM (teaching_material_grade_scope.sql). Schema đích: public của Supabase RIÊNG của thầy. Chỉ schema, không dữ liệu.
create or replace function public.ai_search_agent_material(p_agent_id uuid,p_question text,p_grade integer)
returns table(id uuid,title text,excerpt text) language sql stable set search_path='' as $$
with a as(select material_folder_id from public.ai_teaching_agents where id=p_agent_id),
q as(select websearch_to_tsquery('simple',array_to_string(tsvector_to_array(to_tsvector('simple',left(p_question,1000))),' OR ')) as terms)
select d.id,d.title,left(ts_headline('simple',d.content,q.terms,'MaxFragments=2,MaxWords=240,MinWords=30,StartSel=,StopSel='),4000)
from public.ai_practice_documents d cross join q cross join a
where (d.folder_id=a.material_folder_id or (a.material_folder_id is null and d.agent_id=p_agent_id))
and d.kind='reference' and d.status='published'
and (d.grade is null or d.grade=p_grade)
and to_tsvector('simple',d.content)@@q.terms
order by ts_rank(to_tsvector('simple',d.content),q.terms) desc,d.id limit 4;
$$;
revoke all on function public.ai_search_agent_material(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.ai_search_agent_material(uuid,text,integer) to service_role;
