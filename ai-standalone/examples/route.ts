// Thay nội dung src/app/api/ai/[...path]/route.ts của web ôn thi bằng file này
// (sau khi chép thư mục src/ai của gói vào src/lib/thay-vinh-ai/).
// Giữ nguyên kiểm đăng nhập của web; bỏ fetch sang CRM_API_ORIGIN.
import { getMembershipAccess } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { handleAiRequest } from "@/lib/thay-vinh-ai/handlers";

type RouteContext = { params: Promise<{ path: string[] }> };

export const dynamic = "force-dynamic";
export const preferredRegion = "sin1";
export const maxDuration = 120;

async function run(request: Request, context: RouteContext) {
  const path = (await context.params).path.join("/");
  const access = await getMembershipAccess();
  if (!access.user) {
    return Response.json({ error: "Vui lòng đăng nhập lại để dùng Thầy Vinh AI.", code: "session_refresh_required" }, { status: 401 });
  }
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token || "";
  if (error || !accessToken) {
    return Response.json({ error: "Vui lòng đăng nhập lại để dùng Thầy Vinh AI.", code: "session_refresh_required" }, { status: 401 });
  }
  return handleAiRequest(request, path, { accessToken, publicPrefix: "/hoc" });
}

export const GET = run;
export const POST = run;
export const PATCH = run;
export const DELETE = run;
