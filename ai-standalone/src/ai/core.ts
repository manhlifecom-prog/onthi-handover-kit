// Tách từ CRM (src/lib/thay-vinh-ai.ts). Đã bỏ: next/headers, cookie CRM,
// storage-binding CRM, tenant_key cố định của hệ sinh thái dùng chung.
// Xác thực: web ôn thi tự lấy access token Supabase của học sinh rồi truyền vào.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const DEFAULT_AI_COURSE_ID = process.env.THAY_VINH_AI_DEFAULT_COURSE_ID?.trim() || "tvt-free-secret-gifts";

export type AiAnswerMode = "guided" | "direct";
export type AiRow = Record<string, unknown>;

export class AiHttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type AiStudentContext = {
  userId: string;
  supabase: SupabaseClient;
  profile: AiRow;
  enrollments: AiRow[];
  consent: AiRow | null;
  eligibility: AiEligibility;
};

export type AiEligibility = {
  enabled: boolean;
  reason: string | null;
  age: number | null;
  guardianVerified: boolean;
  zdrApproved: boolean;
};

export function aiSchema() {
  return process.env.THAY_VINH_AI_DB_SCHEMA?.trim() || "public";
}

function supabaseUrl() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url) throw new AiHttpError(503, "Chưa cấu hình Supabase cho Thầy Vinh AI.", "supabase_not_configured");
  return url;
}

/** Client quyền service_role. Chỉ dùng phía server; mọi truy vấn đều lọc theo userId đã xác thực. */
export function createAdminClient(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new AiHttpError(503, "Chưa cấu hình khóa máy chủ Supabase.", "supabase_not_configured");
  return createClient(supabaseUrl(), key, {
    db: { schema: aiSchema() },
    auth: { autoRefreshToken: false, persistSession: false },
  }) as SupabaseClient;
}

export function hasServiceRoleEnv() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function verifyAccessToken(accessToken: string) {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!anon) throw new AiHttpError(503, "Chưa cấu hình Supabase cho Thầy Vinh AI.", "supabase_not_configured");
  const client = createClient(supabaseUrl(), anon, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await client.auth.getClaims(accessToken);
  if (error || !data?.claims?.sub) return null;
  return String(data.claims.sub);
}

export type AuthVerifier = (accessToken: string) => Promise<string | null>;

export async function getAiStudentContext(accessToken: string, verify: AuthVerifier = verifyAccessToken): Promise<AiStudentContext> {
  const userId = accessToken ? await verify(accessToken) : null;
  if (!userId) throw new AiHttpError(401, "Vui lòng đăng nhập lại để dùng Thầy Vinh AI.", "authentication_required");
  const supabase = createAdminClient();
  const now = new Date().toISOString();
  const [profileResult, enrollmentResult, consentResult] = await Promise.all([
    supabase.from("elearning_profiles").select("id, current_grade, math_level, role, status").eq("id", userId).maybeSingle(),
    supabase.from("elearning_enrollments")
      .select("id, course_id, status, access_starts_at, access_expires_at")
      .eq("user_id", userId).eq("status", "active").lte("access_starts_at", now)
      .or(`access_expires_at.is.null,access_expires_at.gt.${now}`),
    supabase.from("ai_guardian_consents")
      .select("date_of_birth, guardian_email, guardian_zalo_id, guardian_email_verified_at, guardian_zalo_verified_at, consented_at, status")
      .eq("user_id", userId).maybeSingle(),
  ]);
  if (profileResult.error) throw new AiHttpError(500, "Chưa tải được hồ sơ học.", "profile_load_failed");
  if (enrollmentResult.error) throw new AiHttpError(500, "Chưa tải được khóa học.", "enrollment_load_failed");
  if (consentResult.error) throw new AiHttpError(500, "Chưa tải được đồng ý của phụ huynh.", "consent_load_failed");
  if (!profileResult.data || profileResult.data.status !== "active") {
    throw new AiHttpError(403, "Tài khoản học chưa được kích hoạt.", "student_profile_inactive");
  }
  const consent = (consentResult.data ?? null) as AiRow | null;
  const enrollments = (enrollmentResult.data ?? []) as AiRow[];
  return {
    userId, supabase, profile: profileResult.data as AiRow, enrollments, consent,
    eligibility: evaluateAiEligibility({ consent }),
  };
}

export async function requireAiStudent(accessToken: string, verify?: AuthVerifier) {
  const context = await getAiStudentContext(accessToken, verify);
  if (!context.eligibility.enabled) {
    throw new AiHttpError(403, eligibilityMessage(context.eligibility.reason), context.eligibility.reason || "ai_not_eligible");
  }
  assertAiEnabled();
  return context;
}

export function assertAiEnabled() {
  if (process.env.THAY_VINH_AI_ENABLED?.trim().toLowerCase() !== "true") {
    throw new AiHttpError(503, "Thầy Vinh AI đang tạm khóa để kiểm soát ngân sách.", "ai_kill_switch_active");
  }
}

export function evaluateAiEligibility(input: { consent: AiRow | null }): AiEligibility {
  const age = ageFromBirthDate(asString(input.consent?.date_of_birth));
  const guardianVerified = Boolean(
    input.consent?.status === "verified" && input.consent?.consented_at &&
    input.consent?.guardian_email_verified_at && input.consent?.guardian_zalo_verified_at,
  );
  const zdrApproved = process.env.OPENAI_ZDR_APPROVED?.trim().toLowerCase() === "true";
  const reason = age != null && age < 13 && !zdrApproved ? "zdr_approval_required" : null;
  return { enabled: reason == null, reason, age, guardianVerified, zdrApproved };
}

export async function assertConversationOwnership(context: AiStudentContext, conversationId: string): Promise<AiRow> {
  if (!isUuid(conversationId)) throw new AiHttpError(400, "Mã hội thoại không hợp lệ.", "invalid_conversation_id");
  const { data, error } = await context.supabase.from("ai_conversations")
    .select("id, user_id, title, current_grade, course_id, lesson_id, answer_mode, teaching_agent_id, practice_document_id, last_message_at, created_at")
    .eq("id", conversationId).eq("user_id", context.userId).maybeSingle();
  if (error) throw new AiHttpError(500, "Chưa tải được hội thoại.", "conversation_load_failed");
  if (!data) throw new AiHttpError(404, "Không tìm thấy hội thoại.", "conversation_not_found");
  return data as AiRow;
}

export function canUseAiCourse(context: Pick<AiStudentContext, "enrollments">, courseId: string) {
  return courseId === DEFAULT_AI_COURSE_ID || context.enrollments.some((row) => asString(row.course_id) === courseId);
}

export function studentGrade(context: Pick<AiStudentContext, "profile">) {
  const grade = Number(context.profile.current_grade);
  return Number.isInteger(grade) && grade >= 1 && grade <= 12 ? grade : null;
}

export function aiErrorResponse(error: unknown) {
  const status = error instanceof AiHttpError ? error.status : 500;
  const code = error instanceof AiHttpError ? error.code : "internal_error";
  // Lỗi nội bộ không trả nguyên văn (tránh lộ tên bảng/cấu hình).
  const message = error instanceof AiHttpError ? error.message : "Có lỗi khi xử lý yêu cầu AI.";
  if (!(error instanceof AiHttpError)) console.error("thay_vinh_ai_internal_error", error instanceof Error ? error.message : error);
  return Response.json({ error: message, code }, { status });
}

export function asString(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function ageFromBirthDate(value: string, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const birth = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(birth.getTime()) || birth > today) return null;
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  if (today.getUTCMonth() < birth.getUTCMonth() || (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}

function eligibilityMessage(reason: string | null) {
  if (reason === "zdr_approval_required") return "AI cho học sinh dưới 13 tuổi đang chờ phê duyệt Zero Data Retention.";
  return "Tài khoản chưa đủ điều kiện dùng Thầy Vinh AI.";
}
