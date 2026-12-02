// Gộp 10 route /api/ai/* của CRM thành 1 bộ điều phối, để web ôn thi gọi
// thẳng trong route catch-all /hoc/api/ai/[...path] thay vì proxy sang CRM.
import { createHash } from "node:crypto";

import { reserveOrganizationBudget, releaseOrganizationBudget } from "./billing.ts";
import {
  AiHttpError, DEFAULT_AI_COURSE_ID, ageFromBirthDate, aiErrorResponse, asString,
  assertConversationOwnership, canUseAiCourse, createAdminClient, getAiStudentContext,
  hasServiceRoleEnv, isUuid, requireAiStudent, studentGrade,
  type AiAnswerMode, type AiRow, type AiStudentContext, type AuthVerifier,
} from "./core.ts";
import { generateTutorAnswer, moderateTutorInput, tutorModel } from "./openai.ts";
import { streamAnswer, streamAnswerTask, tokenUsage } from "./stream.ts";
import {
  agentUsage, documentInput, finishAgentTurn, listAgentDocuments, listStudentTeachingAgents,
  loadPracticeDocument, loadTeachingAgent, practiceEventSummary, practiceEvents,
  reserveAgentTurn, searchTeachingMaterial, signedPracticeFile,
} from "./teaching-agents.ts";

export const DEFAULT_TUTOR_AGENT_ID = process.env.THAY_VINH_AI_DEFAULT_AGENT_ID?.trim() || "e6d702e3-0d5e-4890-a8e9-6494d681aa01";

const UUID = "[0-9a-f-]{36}";
export const ALLOWED_AI_PATHS = [
  /^bootstrap$/, /^teaching-agents$/, /^practice-events$/,
  new RegExp(`^teaching-agents/${UUID}/(?:documents|usage)$`, "i"),
  new RegExp(`^practice-documents/${UUID}$`, "i"),
  /^conversations$/, new RegExp(`^conversations/${UUID}$`, "i"), /^messages$/, /^consent$/,
] as const;

export type AiRequestOptions = {
  /** Access token Supabase của học sinh (web lấy từ phiên đăng nhập). */
  accessToken: string;
  /** Tiền tố URL công khai của web, mặc định /hoc (basePath web ôn thi). */
  publicPrefix?: string;
  /** Chỉ dùng cho test. */
  verify?: AuthVerifier;
};

export async function handleAiRequest(request: Request, path: string, options: AiRequestOptions): Promise<Response> {
  if (!ALLOWED_AI_PATHS.some((pattern) => pattern.test(path))) {
    return Response.json({ error: "Đường dẫn AI không hợp lệ.", code: "ai_path_not_allowed" }, { status: 404 });
  }
  const method = request.method.toUpperCase();
  const [head, id, sub] = path.split("/");
  const token = options.accessToken;
  const v = options.verify;
  try {
    if (head === "bootstrap" && method === "GET") return await bootstrap(token, v);
    if (head === "consent" && method === "GET") return await consentGet(token, v);
    if (head === "consent" && method === "PATCH") return await consentPatch(request, token, v);
    if (head === "conversations" && !id && method === "GET") return await conversationsList(token, v);
    if (head === "conversations" && !id && method === "POST") return await conversationsCreate(request, token, v);
    if (head === "conversations" && id && method === "GET") return await conversationGet(id, token, v, options.publicPrefix ?? "/hoc");
    if (head === "conversations" && id && method === "DELETE") return await conversationDelete(id, token, v);
    if (head === "messages" && method === "POST") return await messagesPost(request, token, v);
    if (head === "practice-events" && method === "POST") return await practiceEventPost(request, token, v);
    if (head === "teaching-agents" && !id && method === "GET") {
      const context = await getAiStudentContext(token, v);
      return Response.json({ agents: await listStudentTeachingAgents(context) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (head === "teaching-agents" && sub === "documents" && method === "GET") {
      const context = await getAiStudentContext(token, v);
      return Response.json({ documents: await listAgentDocuments(context, id) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (head === "teaching-agents" && sub === "usage" && method === "GET") {
      const context = await getAiStudentContext(token, v);
      const conversation = new URL(request.url).searchParams.get("conversationId") || undefined;
      return Response.json({ usage: await agentUsage(context, id, conversation) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (head === "practice-documents" && method === "GET") return await practiceDocumentGet(request, id, token, v);
    return Response.json({ error: "Phương thức không được hỗ trợ.", code: "method_not_allowed" }, { status: 405 });
  } catch (error) {
    return aiErrorResponse(error);
  }
}

async function bootstrap(token: string, v?: AuthVerifier) {
  const context = await getAiStudentContext(token, v);
  const conversations = await context.supabase.from("ai_conversations")
    .select("id, title, current_grade, course_id, lesson_id, answer_mode, teaching_agent_id, practice_document_id, last_message_at")
    .eq("user_id", context.userId).order("last_message_at", { ascending: false }).limit(20);
  if (conversations.error) throw new Error(conversations.error.message);
  return Response.json({
    profile: { mathLevel: context.profile.math_level ?? null, currentGrade: studentGrade(context), crmStudentId: null },
    eligibility: context.eligibility,
    consent: {
      status: context.consent?.status ?? "pending",
      dateOfBirth: context.consent?.date_of_birth ?? null,
      guardianEmailVerified: Boolean(context.consent?.guardian_email_verified_at),
      guardianZaloVerified: Boolean(context.consent?.guardian_zalo_verified_at),
    },
    enrollments: context.enrollments.map((row) => ({ courseId: row.course_id, accessExpiresAt: row.access_expires_at })),
    wallet: { available_credits: 0 },
    billing: { unlimited: true, model: tutorModel() },
    conversations: conversations.data ?? [],
    retention: { messagesDays: 90, originalAttachmentsDays: 30 },
  });
}

async function consentGet(token: string, v?: AuthVerifier) {
  const context = await getAiStudentContext(token, v);
  return Response.json({
    consent: {
      dateOfBirth: context.consent?.date_of_birth ?? null,
      guardianEmail: maskEmail(asString(context.consent?.guardian_email)),
      guardianZaloId: maskValue(asString(context.consent?.guardian_zalo_id)),
      emailVerified: Boolean(context.consent?.guardian_email_verified_at),
      zaloVerified: Boolean(context.consent?.guardian_zalo_verified_at),
      consentedAt: context.consent?.consented_at ?? null,
      status: context.consent?.status ?? "pending",
    },
  });
}

async function consentPatch(request: Request, token: string, v?: AuthVerifier) {
  const context = await getAiStudentContext(token, v);
  const body = (await request.json().catch(() => ({}))) as AiRow;
  const dateOfBirth = asString(body.dateOfBirth);
  const guardianEmail = asString(body.guardianEmail).trim().toLowerCase();
  const guardianZaloId = asString(body.guardianZaloId).trim();
  const age = ageFromBirthDate(dateOfBirth);
  if (age == null) throw new AiHttpError(400, "Ngày sinh không hợp lệ.", "invalid_birth_date");
  if (guardianEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) throw new AiHttpError(400, "Email phụ huynh không hợp lệ.", "invalid_guardian_email");
  if (guardianZaloId && (guardianZaloId.length < 5 || guardianZaloId.length > 100)) throw new AiHttpError(400, "Tài khoản Zalo phụ huynh không hợp lệ.", "invalid_guardian_zalo");
  const changed = asString(context.consent?.guardian_email).toLowerCase() !== guardianEmail
    || asString(context.consent?.guardian_zalo_id) !== guardianZaloId
    || asString(context.consent?.date_of_birth).slice(0, 10) !== dateOfBirth;
  if (!hasServiceRoleEnv()) throw new AiHttpError(503, "Dịch vụ xác minh phụ huynh chưa được cấu hình.", "guardian_service_not_configured");
  // Trường xác minh do backend sở hữu: học sinh không tự xác minh được.
  const { error } = await createAdminClient().from("ai_guardian_consents").upsert({
    user_id: context.userId,
    date_of_birth: dateOfBirth,
    guardian_email: guardianEmail || null,
    guardian_zalo_id: guardianZaloId || null,
    guardian_email_hash: guardianEmail ? sha256(guardianEmail) : null,
    guardian_zalo_hash: guardianZaloId ? sha256(guardianZaloId) : null,
    ...(changed ? { guardian_email_verified_at: null, guardian_zalo_verified_at: null, consented_at: null, status: "pending" } : {}),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return Response.json({ status: age < 13 ? "pending" : "age_verified", verificationRequired: age < 13 });
}

const CONVERSATION_FIELDS = "id, title, current_grade, course_id, lesson_id, answer_mode, teaching_agent_id, practice_document_id, last_message_at, created_at";

async function conversationsList(token: string, v?: AuthVerifier) {
  const context = await requireAiStudent(token, v);
  const { data, error } = await context.supabase.from("ai_conversations").select(CONVERSATION_FIELDS)
    .eq("user_id", context.userId).order("last_message_at", { ascending: false }).limit(50);
  if (error) throw new Error(error.message);
  return Response.json({ conversations: data ?? [] });
}

async function conversationsCreate(request: Request, token: string, v?: AuthVerifier) {
  const context = await requireAiStudent(token, v);
  const body = (await request.json().catch(() => ({}))) as AiRow;
  const courseId = asString(body.courseId) || DEFAULT_AI_COURSE_ID;
  const lessonId = asString(body.lessonId) || null;
  const answerMode: AiAnswerMode = body.answerMode === "direct" ? "direct" : "guided";
  if (!canUseAiCourse(context, courseId)) throw new AiHttpError(403, "Khóa học không thuộc quyền truy cập hiện tại.", "course_not_entitled");
  if (lessonId) {
    const { data: lesson, error } = await context.supabase.from("elearning_lessons").select("id")
      .eq("id", lessonId).eq("course_id", courseId).eq("status", "active").maybeSingle();
    if (error) throw new Error(error.message);
    if (!lesson) throw new AiHttpError(403, "Bài học không thuộc khóa được cấp.", "lesson_not_entitled");
  }
  const agentId = asString(body.teachingAgentId) || null;
  const documentId = asString(body.practiceDocumentId) || null;
  if (documentId && !agentId) throw new AiHttpError(400, "Cần chọn giáo án của đề.", "document_agent_required");
  if (agentId) {
    await loadTeachingAgent(context, agentId);
    if (documentId) await loadPracticeDocument(context, agentId, documentId);
  }
  const title = asString(body.title).trim().slice(0, 120) || "Hỏi Thầy Vinh AI";
  const { data, error } = await context.supabase.from("ai_conversations").insert({
    user_id: context.userId, title, current_grade: studentGrade(context), course_id: courseId, lesson_id: lessonId,
    answer_mode: answerMode, teaching_agent_id: agentId, practice_document_id: documentId,
  }).select(CONVERSATION_FIELDS).single();
  if (error) throw new Error(error.message);
  return Response.json({ conversation: data }, { status: 201 });
}

async function conversationGet(id: string, token: string, v: AuthVerifier | undefined, prefix: string) {
  const context = await requireAiStudent(token, v);
  const conversation = await assertConversationOwnership(context, id);
  const { data: messages, error } = await context.supabase.from("ai_messages")
    .select("id, role, input_kind, content, model, input_tokens, output_tokens, citations, created_at")
    .eq("conversation_id", id).eq("user_id", context.userId).order("created_at", { ascending: true }).limit(200);
  if (error) throw new Error(error.message);
  const agentId = asString(conversation.teaching_agent_id);
  if (agentId) await loadTeachingAgent(context, agentId);
  const events = agentId ? await practiceEvents(context, id) : [];
  const document = agentId && conversation.practice_document_id ? await loadPracticeDocument(context, agentId, asString(conversation.practice_document_id)) : null;
  const firstUser = messages?.find((m) => m.role === "user")?.id;
  const chatMessages = (messages || []).map((m) => m.id === firstUser && document?.storage_path
    ? { ...m, attachment: { title: asString(document.title), href: `${prefix}/api/ai/practice-documents/${document.id}?agentId=${agentId}&download=1` } }
    : m);
  const history = [...chatMessages, ...events.map((e) => ({ ...e, role: "event", content: e.content || e.kind }))]
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return Response.json({ conversation, messages: history });
}

async function conversationDelete(id: string, token: string, v?: AuthVerifier) {
  const context = await requireAiStudent(token, v);
  await assertConversationOwnership(context, id);
  const { error } = await context.supabase.from("ai_conversations").delete().eq("id", id).eq("user_id", context.userId);
  if (error) throw new Error(error.message);
  return new Response(null, { status: 204 });
}

async function practiceDocumentGet(request: Request, id: string, token: string, v?: AuthVerifier) {
  const context = await getAiStudentContext(token, v);
  if (!isUuid(id)) throw new AiHttpError(400, "Mã đề không hợp lệ.", "invalid_document");
  const result = await context.supabase.from("ai_practice_documents").select("agent_id").eq("id", id).eq("status", "published").maybeSingle();
  if (result.error || !result.data) throw new AiHttpError(404, "Không tìm thấy đề.", "document_not_found");
  const url = new URL(request.url);
  const agentId = url.searchParams.get("agentId") || asString(result.data.agent_id);
  await loadTeachingAgent(context, agentId);
  const doc = await loadPracticeDocument(context, agentId, id);
  const fileUrl = await signedPracticeFile(context, doc);
  if (fileUrl && url.searchParams.get("download") === "1") return new Response(null, { status: 302, headers: { Location: fileUrl, "Cache-Control": "no-store" } });
  return Response.json({ document: { id: doc.id, title: doc.title, content: doc.content, mime_type: doc.mime_type, fileUrl } }, { headers: { "Cache-Control": "no-store" } });
}

async function practiceEventPost(request: Request, token: string, v?: AuthVerifier) {
  const context = await requireAiStudent(token, v);
  const body = (await request.json().catch(() => ({}))) as AiRow;
  const kind = asString(body.kind), seconds = Number(body.seconds), key = asString(body.eventKey);
  if (!["away", "thinking_expired"].includes(kind) || !Number.isInteger(seconds) || seconds < 0 || seconds > 86400 || !/^event:[a-f0-9-]{36}$/i.test(key)) {
    throw new AiHttpError(400, "Tín hiệu học không hợp lệ.", "invalid_practice_event");
  }
  const conversation = await assertConversationOwnership(context, asString(body.conversationId));
  if (!conversation.teaching_agent_id) throw new AiHttpError(400, "Hội thoại chưa chọn giáo án.", "practice_agent_required");
  const { agent } = await loadTeachingAgent(context, asString(conversation.teaching_agent_id));
  if ((kind === "away" && !agent.away_enabled) || (kind === "thinking_expired" && !agent.thinking_enabled)) {
    throw new AiHttpError(400, "Tính năng chưa bật trong giáo án.", "practice_hint_disabled");
  }
  const find = () => context.supabase.from("ai_practice_events").select("id,content,created_at")
    .eq("user_id", context.userId).eq("event_key", key).eq("conversation_id", conversation.id);
  const existing = await find().maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return Response.json({ event: { ...existing.data, role: "event" } });
  const count = await context.supabase.from("ai_practice_events").select("id", { count: "exact", head: true })
    .eq("user_id", context.userId).eq("conversation_id", conversation.id).gte("created_at", new Date(Date.now() - 60000).toISOString());
  if (count.error) throw count.error;
  if ((count.count || 0) >= 60) throw new AiHttpError(429, "Vui lòng chờ một chút.", "practice_event_rate_limited");
  const content = asString(kind === "away" ? agent.away_warning_text : agent.thinking_expired_text);
  const saved = await context.supabase.from("ai_practice_events")
    .insert({ user_id: context.userId, conversation_id: conversation.id, kind, seconds, content, event_key: key })
    .select("id,content,created_at").single();
  if (saved.error?.code === "23505") {
    const again = await find().single();
    if (again.error) throw again.error;
    return Response.json({ event: { ...again.data, role: "event" } });
  }
  if (saved.error) throw saved.error;
  return Response.json({ event: { ...saved.data, role: "event" } });
}

const MAX_QUESTION_CHARS = 6_000;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_MESSAGES_PER_MINUTE = 10;

async function messagesPost(request: Request, token: string, v?: AuthVerifier) {
  let context: AiStudentContext | null = null;
  let idempotencyKey = "";
  let agentReserved = false;
  let agentAnswerSaved = false;
  try {
    context = await requireAiStudent(token, v);
    const body = (await request.json().catch(() => ({}))) as AiRow;
    const conversationId = asString(body.conversationId);
    const question = asString(body.content).trim();
    idempotencyKey = asString(body.idempotencyKey || request.headers.get("idempotency-key")).trim();
    if (!question || question.length > MAX_QUESTION_CHARS) throw new AiHttpError(400, "Câu hỏi phải có từ 1 đến 6.000 ký tự.", "invalid_question_length");
    if (!/^[A-Za-z0-9:_-]{12,160}$/.test(idempotencyKey)) throw new AiHttpError(400, "Thiếu idempotency key hợp lệ.", "invalid_idempotency_key");
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    const [conversation, existingResult, rateLimitResult] = await Promise.all([
      assertConversationOwnership(context, conversationId),
      context.supabase.from("ai_messages").select("id, content, citations, model, input_tokens, output_tokens")
        .eq("user_id", context.userId).eq("request_id", idempotencyKey).eq("role", "assistant").maybeSingle(),
      context.supabase.from("ai_messages").select("id", { count: "exact", head: true })
        .eq("user_id", context.userId).eq("role", "user").gte("created_at", oneMinuteAgo),
    ]);
    const courseId = asString(conversation.course_id);
    const lessonId = asString(conversation.lesson_id);
    if (!canUseAiCourse(context, courseId)) throw new AiHttpError(403, "Khóa học không còn quyền truy cập.", "course_not_entitled");
    if (existingResult.error) throw new Error(existingResult.error.message);
    const existing = existingResult.data;
    if (existing) return streamAnswer({
      messageId: asString(existing.id), text: asString(existing.content),
      citations: Array.isArray(existing.citations) ? existing.citations as AiRow[] : [],
      model: asString(existing.model), usage: tokenUsage(existing.input_tokens, existing.output_tokens),
    });
    const teachingAgentId = asString(conversation.teaching_agent_id);
    const teaching = teachingAgentId ? await loadTeachingAgent(context, teachingAgentId) : null;
    const practiceId = asString(conversation.practice_document_id);
    const practice = teaching && practiceId ? await loadPracticeDocument(context, teachingAgentId, practiceId, teaching.agent) : null;
    if (rateLimitResult.error) throw new Error(rateLimitResult.error.message);
    if ((rateLimitResult.count ?? 0) >= MAX_MESSAGES_PER_MINUTE) throw new AiHttpError(429, "Con gửi hơi nhanh. Hãy chờ một chút rồi hỏi tiếp nhé.", "ai_rate_limited");
    if (teaching) {
      await reserveAgentTurn(context, teachingAgentId, conversationId, idempotencyKey);
      agentReserved = true;
    }
    const imageDataUrl = normalizeImageDataUrl(body.imageDataUrl);
    const kind = imageDataUrl ? "image" as const : "text" as const;
    const none = Promise.resolve({ data: null, error: null });
    const [practiceInput, teachingMaterial, eventSummary, inputModeration, historyResult, memoryResult, progressResult, lessonResult, defaultTutorResult] = await Promise.all([
      documentInput(context, practice),
      teaching ? searchTeachingMaterial(context, teachingAgentId, question, Number(practice?.grade) || studentGrade(context)) : Promise.resolve([]),
      teaching ? practiceEventSummary(context, conversationId) : Promise.resolve(""),
      moderateTutorInput({ text: question, imageDataUrl }),
      context.supabase.from("ai_messages").select("role, content").eq("conversation_id", conversationId)
        .eq("user_id", context.userId).order("created_at", { ascending: false }).limit(teaching ? 100 : 12),
      context.supabase.from("ai_learning_memory").select("topic, mastery, common_mistakes, goal, explanation_preference")
        .eq("user_id", context.userId).order("updated_at", { ascending: false }).limit(12),
      lessonId ? context.supabase.from("elearning_progress").select("status, watch_seconds, completed_at, last_watched_at")
        .eq("user_id", context.userId).eq("course_id", courseId).eq("lesson_id", lessonId).maybeSingle() : none,
      lessonId ? context.supabase.from("elearning_lessons").select("title").eq("id", lessonId).eq("course_id", courseId).maybeSingle() : none,
      !teaching ? context.supabase.from("ai_teaching_agents").select("instructions,name").eq("id", DEFAULT_TUTOR_AGENT_ID).eq("status", "published").maybeSingle() : none,
    ]);
    for (const result of [historyResult, memoryResult, progressResult, lessonResult, defaultTutorResult]) {
      if (result.error) throw new Error(result.error.message);
    }
    if (inputModeration.flagged) {
      await recordSafetyIncident(context, conversationId, inputModeration.categories, "input");
      throw new AiHttpError(422, safetyResponse(inputModeration.categories), "unsafe_input_blocked");
    }
    const { error: userMessageError } = await context.supabase.from("ai_messages").insert({
      conversation_id: conversationId, user_id: context.userId, role: "user", input_kind: kind,
      content: question, request_id: idempotencyKey, moderation: inputModeration.raw,
    }).select("id").single();
    if (userMessageError?.code === "23505") throw new AiHttpError(409, "Yêu cầu này đang xử lý hoặc đã kết thúc. Vui lòng không gửi lặp.", "duplicate_ai_request");
    if (userMessageError) throw new Error(userMessageError.message);

    const answerMode: AiAnswerMode = body.answerMode === "direct" || conversation.answer_mode === "direct" ? "direct" : "guided";
    const actor = context;
    return streamAnswerTask(async (onSafeDelta) => {
      try {
        const answer = await generateTutorAnswer({
          question, imageDataUrl, ...practiceInput,
          referenceText: teachingMaterial.map((m) => `${m.title}: ${m.excerpt}`).join("\n\n"),
          practiceEvents: eventSummary,
          defaultTutorInstructions: !teaching ? asString((defaultTutorResult.data as AiRow | null)?.instructions) : undefined,
          defaultTutorName: !teaching ? asString((defaultTutorResult.data as AiRow | null)?.name) : undefined,
          teachingName: teaching ? asString(teaching.agent.name) : undefined,
          teachingInstructions: teaching ? asString(teaching.agent.instructions) : undefined,
          practiceText: practice ? `Đề đang chọn: ${asString(practice.title)}\n${asString(practice.content)}` : undefined,
          allowGeneralKnowledge: teaching ? Boolean(teaching.agent.allow_general_knowledge) : undefined,
          trackOffTopic: teaching ? teaching.agent.off_topic_limit != null : false,
          answerMode,
          grade: Number(practice?.grade) || studentGrade(actor),
          mathLevel: asString(actor.profile.math_level),
          courseId, lessonId: lessonId || undefined,
          lessonTitle: asString((lessonResult.data as AiRow | null)?.title),
          progressSummary: progressResult.data ? JSON.stringify(progressResult.data) : "",
          memorySummary: memoryResult.data?.length ? JSON.stringify(memoryResult.data) : "",
          history: (historyResult.data ?? []).reverse().flatMap((message) => {
            const role = message.role === "assistant" ? "assistant" as const : message.role === "user" ? "user" as const : null;
            return role ? [{ role, content: asString(message.content) }] : [];
          }),
        }, { onSafeDelta, beforeGenerate: (estimate) => reserveOrganizationBudget(actor, idempotencyKey, estimate) });

        const citations = teaching ? teachingMaterial.map((m) => ({ title: m.title, sourceId: m.id })) : await authorizedCitations(actor, answer.citations.map((item) => item.fileId));
        const { data: assistantMessage, error: assistantError } = await actor.supabase.from("ai_messages").insert({
          conversation_id: conversationId, user_id: actor.userId, role: "assistant", input_kind: kind,
          content: answer.text, model: answer.model, request_id: idempotencyKey, citations,
          input_tokens: answer.usage.inputTokens, output_tokens: answer.usage.outputTokens,
          moderation: { ...answer.rawModeration, billing_usage: answer.billing },
        }).select("id, created_at").single();
        if (assistantError && assistantError.code !== "23505") throw new Error(assistantError.message);
        if (agentReserved) {
          agentAnswerSaved = true;
          await finishAgentTurn(actor, idempotencyKey, answer.offTopic ? "off_topic" : "completed", answer.usage);
        }
        const now = new Date().toISOString();
        await actor.supabase.from("ai_conversations").update({ answer_mode: answerMode, last_message_at: now, updated_at: now })
          .eq("id", conversationId).eq("user_id", actor.userId);
        return { messageId: asString(assistantMessage?.id), text: answer.text, citations, model: answer.model, usage: tokenUsage(answer.usage.inputTokens, answer.usage.outputTokens) };
      } catch (error) {
        await releaseOrganizationBudget(actor, idempotencyKey);
        if (agentReserved && !agentAnswerSaved) {
          try { await finishAgentTurn(actor, idempotencyKey, "failed"); } catch { /* Lượt giữ chỗ tự hết hạn. */ }
        }
        throw error;
      }
    }, async (error) => await aiErrorResponse(error).json());
  } catch (error) {
    if (context && agentReserved && !agentAnswerSaved) {
      try { await finishAgentTurn(context, idempotencyKey, "failed"); } catch { /* Lượt giữ chỗ tự hết hạn. */ }
    }
    return aiErrorResponse(error);
  }
}

export function normalizeImageDataUrl(value: unknown) {
  const input = asString(value).trim();
  if (!input) return undefined;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(input);
  if (!match) throw new AiHttpError(400, "Ảnh phải là PNG, JPEG hoặc WEBP.", "invalid_image");
  if (Math.floor((match[2].length * 3) / 4) > MAX_IMAGE_BYTES) throw new AiHttpError(413, "Ảnh vượt quá 8 MB.", "image_too_large");
  return input;
}

async function authorizedCitations(context: AiStudentContext, fileIds: string[]) {
  const unique = [...new Set(fileIds)].filter(Boolean).slice(0, 20);
  if (unique.length === 0) return [];
  const { data, error } = await context.supabase.from("ai_knowledge_sources")
    .select("title, version, course_ids, lesson_ids, openai_file_id").in("openai_file_id", unique).eq("status", "published");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ fileId: row.openai_file_id, title: row.title, version: row.version, courseIds: row.course_ids, lessonIds: row.lesson_ids }));
}

async function recordSafetyIncident(context: AiStudentContext, conversationId: string, categories: AiRow, stage: "input" | "output") {
  if (!hasServiceRoleEnv()) return;
  const admin = createAdminClient();
  const active = Object.entries(categories).filter(([, value]) => Boolean(value)).map(([name]) => name).slice(0, 10);
  const severity = active.some((name) => name.includes("self-harm") || name.includes("sexual/minors")) ? "critical" : "high";
  const { data: incident, error } = await admin.from("ai_safety_incidents").insert({
    user_id: context.userId, conversation_id: conversationId, category: active.join(",") || "moderation",
    severity, minimal_context: { stage, categories: active },
  }).select("id").single();
  if (error || !incident) return;
  // Chỉ GHI hàng đợi cảnh báo; gói này KHÔNG tự gửi email/Zalo cho phụ huynh.
  const alerts: AiRow[] = [];
  if (context.consent?.guardian_email_verified_at && context.consent.guardian_email) alerts.push({ incident_id: incident.id, channel: "email", destination: context.consent.guardian_email });
  if (context.consent?.guardian_zalo_verified_at && context.consent.guardian_zalo_id) alerts.push({ incident_id: incident.id, channel: "zalo", destination: context.consent.guardian_zalo_id });
  if (alerts.length) await admin.from("ai_safety_alerts").insert(alerts);
}

function safetyResponse(categories: AiRow) {
  const names = Object.entries(categories).filter(([, value]) => Boolean(value)).map(([name]) => name);
  if (names.some((name) => name.includes("self-harm"))) return "Mình rất tiếc vì em đang gặp chuyện khó khăn. Hãy dừng lại, đến gần một người lớn em tin tưởng và nói ngay cho họ biết.";
  return "Nội dung này không phù hợp với luồng học tập. Em hãy trao đổi với phụ huynh hoặc một người lớn tin tưởng.";
}

function sha256(value: string) { return createHash("sha256").update(value).digest("hex"); }
function maskEmail(value: string) {
  const [name, domain] = value.split("@");
  return name && domain ? `${name.slice(0, 2)}***@${domain}` : "";
}
function maskValue(value: string) { return value ? `${value.slice(0, 3)}***${value.slice(-2)}` : ""; }
