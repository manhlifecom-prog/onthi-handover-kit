
import {AiHttpError,asString,isUuid,type AiStudentContext,type AiRow} from './core.ts';
const PUBLIC_FIELDS='id,name,description,greeting,status,free_access,required_course_ids,normal_limit,pro_limit,cycle,reset_hour,conversation_limit,off_topic_limit,allow_general_knowledge,away_warning_seconds,away_warning_text,thinking_seconds,extension_seconds,max_extensions,material_folder_id,cycle_enabled,conversation_enabled,reset_minute,reset_weekday,reset_monthday,reset_month,quota_display_text,cycle_exhausted_text,conversation_exhausted_text,away_enabled,thinking_enabled,thinking_expired_text,practice_enabled,practice_seconds,avatar_path';
const BUCKET=process.env.THAY_VINH_AI_KNOWLEDGE_BUCKET?.trim()||'thay-vinh__ai-knowledge';
export async function loadTeachingAgent(context:AiStudentContext,id:string){
 if(!isUuid(id))throw new AiHttpError(400,'Giáo án không hợp lệ.','invalid_agent');
 const [agent,grant]=await Promise.all([context.supabase.from('ai_teaching_agents').select('*').eq('id',id).eq('status','published').maybeSingle(),context.supabase.from('ai_agent_grants').select('tier,active,expires_at').eq('agent_id',id).eq('user_id',context.userId).eq('active',true).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle()]);
 if(agent.error||grant.error)throw new AiHttpError(503,'Chưa tải được giáo án. Vui lòng thử lại.','agent_load_failed');
 if(!agent.data)throw new AiHttpError(404,'Giáo án chưa mở hoặc đã được lưu trữ.','agent_not_found');
 const a=agent.data as AiRow;const courses=Array.isArray(a.required_course_ids)?a.required_course_ids:[];
 const paid=context.enrollments.some(e=>courses.includes(e.course_id));const allowed=a.free_access||grant.data||paid||context.profile.role==='admin';
 if(!allowed)throw new AiHttpError(403,'Tài khoản chưa được cấp quyền học giáo án này.','agent_access_denied');
 return {agent:a,tier:context.profile.role==='admin'||grant.data?.tier==='pro'||paid?'pro':'standard'};
}
export async function listStudentTeachingAgents(context:AiStudentContext){
 const now=new Date().toISOString();
 const [agents,grants]=await Promise.all([context.supabase.from('ai_teaching_agents').select(PUBLIC_FIELDS).eq('status','published').order('created_at',{ascending:true}).limit(200),context.supabase.from('ai_agent_grants').select('agent_id,tier').eq('user_id',context.userId).eq('active',true).or(`expires_at.is.null,expires_at.gt.${now}`)]);
 if(agents.error||grants.error)throw new AiHttpError(503,'Chưa tải được danh sách giáo án.','agent_list_failed');
 return Promise.all((agents.data||[]).map(async a=>{const grant=grants.data?.find(g=>g.agent_id===a.id);const paid=context.enrollments.some(e=>a.required_course_ids.includes(e.course_id));const avatar=a.avatar_path?await context.supabase.storage.from(BUCKET).createSignedUrl(a.avatar_path,3600):null;const {avatar_path:_,...publicAgent}=a;return {...publicAgent,avatar_url:avatar?.data?.signedUrl||null,accessible:Boolean(a.free_access||grant||paid||context.profile.role==='admin')};}));
}
export async function listAgentDocuments(context:AiStudentContext,id:string){
 const {agent}=await loadTeachingAgent(context,id);if(!agent.practice_enabled)return [];
 let q=context.supabase.from('ai_practice_documents').select('id,agent_id,title,grade,status,mime_type').eq('kind','exam').eq('status','published');
 q=agent.material_folder_id?q.eq('folder_id',agent.material_folder_id):q.eq('agent_id',id);
 const {data,error}=await q.order('created_at',{ascending:true}).limit(300);if(error)throw new AiHttpError(503,'Chưa tải được kho đề.','document_list_failed');return data||[];
}
export async function loadPracticeDocument(context:AiStudentContext,agentId:string,id:string,authorizedAgent?:AiRow){
 if(!isUuid(id))throw new AiHttpError(400,'Mã đề không hợp lệ.','invalid_document');
 const agent=authorizedAgent || (await loadTeachingAgent(context,agentId)).agent;if(!agent.practice_enabled)throw new AiHttpError(403,'Giáo án chưa bật luyện đề.','practice_disabled');
 let q=context.supabase.from('ai_practice_documents').select('*').eq('id',id).eq('status','published').eq('kind','exam');
 q=agent.material_folder_id?q.eq('folder_id',agent.material_folder_id):q.eq('agent_id',agentId);
 const {data,error}=await q.maybeSingle();if(error)throw new AiHttpError(503,'Chưa tải được đề.','document_load_failed');if(!data)throw new AiHttpError(403,'Đề không thuộc kho được cấp cho giáo án.','document_not_entitled');return data as AiRow;
}
export async function signedPracticeFile(context:AiStudentContext,doc:AiRow){
 if(!doc.storage_path)return null;const path=asString(doc.storage_path);
 if(!path.startsWith(`teaching-agents/${doc.agent_id}/`))throw new AiHttpError(403,'Tệp đề không hợp lệ.','invalid_document_path');
 const {data,error}=await context.supabase.storage.from(BUCKET).createSignedUrl(path,120);
 if(error||!data?.signedUrl)throw new AiHttpError(503,'Chưa mở được tệp đề.','document_file_failed');return data.signedUrl;
}
export async function documentInput(context:AiStudentContext,doc:AiRow|null){
 if(!doc?.storage_path)return {};
 const path=asString(doc.storage_path);if(!path.startsWith(`teaching-agents/${doc.agent_id}/`))throw new AiHttpError(403,'Tệp đề không hợp lệ.','invalid_document_path');
 const {data,error}=await context.supabase.storage.from(BUCKET).download(path);
 if(error||!data||data.size>3*1024*1024)throw new AiHttpError(503,'Chưa đọc được tệp đề.','document_file_failed');
 const base64=Buffer.from(await data.arrayBuffer()).toString('base64');const mime=asString(doc.mime_type);
 if(mime==='application/pdf')return {practiceFile:{filename:'de-bai.pdf',data:`data:application/pdf;base64,${base64}`}};
 if(!['image/png','image/jpeg','image/webp'].includes(mime))throw new AiHttpError(400,'Định dạng đề chưa hỗ trợ.','invalid_document_type');
 return {practiceImageDataUrl:`data:${mime};base64,${base64}`};
}
export async function agentUsage(context:AiStudentContext,agentId:string,conversationId?:string){
 const {agent,tier}=await loadTeachingAgent(context,agentId);
 const start=await context.supabase.rpc('ai_agent_cycle_window',{p_agent_id:agentId});
 if(start.error)throw new AiHttpError(503,'Chưa tải được hạn mức.','agent_usage_failed');
 const period=context.supabase.from('ai_agent_requests').select('id',{count:'exact',head:true}).eq('user_id',context.userId).eq('agent_id',agentId).gte('created_at',asString(start.data?.[0]?.starts_at)).in('state',['completed','off_topic']);
 const [used,thread]=await Promise.all([period,conversationId?context.supabase.from('ai_agent_requests').select('id',{count:'exact',head:true}).eq('user_id',context.userId).eq('agent_id',agentId).eq('conversation_id',conversationId).in('state',['completed','off_topic']):Promise.resolve({count:0,error:null})]);
 if(used.error||thread.error)throw new AiHttpError(503,'Chưa tải được hạn mức.','agent_usage_failed');
 return {used:used.count||0,limit:!agent.cycle_enabled?null:tier==='pro'?agent.pro_limit:agent.normal_limit,conversationUsed:thread.count||0,conversationLimit:agent.conversation_enabled?agent.conversation_limit:null,cycleStart:start.data?.[0]?.starts_at,nextResetAt:start.data?.[0]?.ends_at,tier};
}
export async function reserveAgentTurn(context:AiStudentContext,agentId:string,conversationId:string,key:string){
 const {data,error}=await context.supabase.rpc('ai_reserve_agent_turn',{p_user_id:context.userId,p_agent_id:agentId,p_conversation_id:conversationId,p_request_key:key});
 if(error){const message=error.message;const known:[string,number,string][]=[['agent_cycle_limited',429,'Con đã dùng hết lượt của chu kỳ này. Hãy quay lại sau khi hạn mức được đặt lại.'],['agent_conversation_limited',429,'Cuộc trò chuyện đã đủ số lượt. Con hãy mở cuộc trò chuyện mới để học tiếp.'],['agent_off_topic_limited',429,'Con đã gửi nhiều nội dung ngoài bài học. Hãy nhờ thầy hỗ trợ hoặc quay lại ở chu kỳ tiếp theo.'],['agent_duplicate_request',409,'Yêu cầu này đang được xử lý. Vui lòng không gửi lặp.'],['agent_access_denied',403,'Tài khoản chưa có quyền dùng giáo án này.']];const hit=known.find(([code])=>message.includes(code));if(hit){const {agent}=await loadTeachingAgent(context,agentId);const configured=hit[0]==='agent_cycle_limited'?asString(agent.cycle_exhausted_text):hit[0]==='agent_conversation_limited'?asString(agent.conversation_exhausted_text):'';throw new AiHttpError(hit[1],configured||hit[2],hit[0]);}throw new AiHttpError(503,'Chưa kiểm tra được hạn mức. Vui lòng thử lại.','agent_reservation_failed');}
 return data as AiRow;
}
export async function finishAgentTurn(context:AiStudentContext,key:string,state:'completed'|'failed'|'off_topic',usage?:{inputTokens:number;outputTokens:number}){const {error}=await context.supabase.from('ai_agent_requests').update({state,input_tokens:usage?.inputTokens||0,output_tokens:usage?.outputTokens||0,updated_at:new Date().toISOString()}).eq('user_id',context.userId).eq('request_key',key).eq('state','pending');if(error)throw new AiHttpError(503,'Chưa cập nhật được lượt sử dụng.','agent_usage_save_failed');}

export async function searchTeachingMaterial(context:AiStudentContext,agentId:string,question:string,grade:number|null){const {data,error}=await context.supabase.rpc('ai_search_agent_material',{p_agent_id:agentId,p_question:question,p_grade:grade});if(error)throw new AiHttpError(503,'Chưa tra được học liệu của giáo án.','agent_material_failed');return (data||[]) as Array<{id:string;title:string;excerpt:string}>;}
export async function practiceEvents(context:AiStudentContext,conversationId:string){const {data,error}=await context.supabase.from('ai_practice_events').select('id,kind,seconds,content,created_at').eq('user_id',context.userId).eq('conversation_id',conversationId).order('created_at',{ascending:true}).limit(500);if(error)throw new AiHttpError(503,'Chưa tải được lịch sử thông báo.','practice_events_failed');return data||[];}
export async function practiceEventSummary(context:AiStudentContext,conversationId:string){const events=await practiceEvents(context,conversationId);const counts=events.reduce((a,e)=>({...a,[e.kind]:(a[e.kind]||0)+1}),{} as Record<string,number>);return `Tổng số thông báo: ${JSON.stringify(counts)}\n`+events.map(e=>`[${e.created_at}] ${e.content||e.kind}`).join('\n');}
