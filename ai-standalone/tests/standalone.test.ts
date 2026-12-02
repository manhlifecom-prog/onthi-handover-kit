import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ageFromBirthDate, assertAiEnabled, canUseAiCourse, evaluateAiEligibility } from "../src/ai/core.ts";
import { handleAiRequest, normalizeImageDataUrl } from "../src/ai/handlers.ts";
import { calculateLunaCost, reserveLunaBudget } from "../src/ai/billing.ts";
import { selectTutorHistory } from "../src/ai/history.ts";
import { moderateTutorInput, tutorReasoningEffort } from "../src/ai/openai.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const req = (path: string, method = "GET") => new Request(`http://localhost/hoc/api/ai/${path}`, { method });

test("đường dẫn ngoài danh sách bị chặn 404 trước khi xác thực", async () => {
  const res = await handleAiRequest(req("../admin"), "../admin", { accessToken: "x", verify: async () => "u" });
  assert.equal(res.status, 404);
  assert.equal((await res.json()).code, "ai_path_not_allowed");
});

test("token không hợp lệ hoặc thiếu trả 401, không chạm DB", async () => {
  for (const path of ["bootstrap", "conversations", "messages", "teaching-agents"]) {
    const res = await handleAiRequest(req(path, path === "messages" ? "POST" : "GET"), path, { accessToken: "bad", verify: async () => null });
    assert.equal(res.status, 401, path);
  }
  const empty = await handleAiRequest(req("bootstrap"), "bootstrap", { accessToken: "" });
  assert.equal(empty.status, 401);
});

test("phương thức không hỗ trợ trả 405 (không cần DB)", async () => {
  const res = await handleAiRequest(req("bootstrap", "DELETE"), "bootstrap", { accessToken: "x", verify: async () => null });
  assert.equal(res.status, 405);
});

test("công tắc tổng THAY_VINH_AI_ENABLED", () => {
  const old = process.env.THAY_VINH_AI_ENABLED;
  delete process.env.THAY_VINH_AI_ENABLED;
  assert.throws(() => assertAiEnabled(), /tạm khóa/);
  process.env.THAY_VINH_AI_ENABLED = "true";
  assert.doesNotThrow(() => assertAiEnabled());
  if (old === undefined) delete process.env.THAY_VINH_AI_ENABLED; else process.env.THAY_VINH_AI_ENABLED = old;
});

test("dưới 13 tuổi cần ZDR; không khai ngày sinh vẫn dùng được", () => {
  delete process.env.OPENAI_ZDR_APPROVED;
  const young = new Date(); young.setUTCFullYear(young.getUTCFullYear() - 10);
  const dob = young.toISOString().slice(0, 10);
  assert.equal(evaluateAiEligibility({ consent: { date_of_birth: dob } }).reason, "zdr_approval_required");
  assert.equal(evaluateAiEligibility({ consent: null }).enabled, true);
  process.env.OPENAI_ZDR_APPROVED = "true";
  assert.equal(evaluateAiEligibility({ consent: { date_of_birth: dob } }).enabled, true);
  delete process.env.OPENAI_ZDR_APPROVED;
  assert.equal(ageFromBirthDate("2010-12-03", new Date("2026-12-02T00:00:00Z")), 15);
  assert.equal(ageFromBirthDate("bad"), null);
});

test("quyền khóa học: khóa miễn phí mặc định hoặc khóa đang ghi danh", () => {
  assert.equal(canUseAiCourse({ enrollments: [] }, "tvt-free-secret-gifts"), true);
  assert.equal(canUseAiCourse({ enrollments: [{ course_id: "lop-9" }] }, "lop-9"), true);
  assert.equal(canUseAiCourse({ enrollments: [{ course_id: "lop-9" }] }, "lop-8"), false);
});

test("ảnh: chỉ PNG/JPEG/WEBP", () => {
  assert.equal(normalizeImageDataUrl(""), undefined);
  assert.ok(normalizeImageDataUrl("data:image/png;base64,AAAA"));
  assert.throws(() => normalizeImageDataUrl("data:image/gif;base64,AAAA"), /PNG/);
});

test("tính chi phí và giữ chỗ ngân sách là số nguyên dương", () => {
  const b = calculateLunaCost({ inputTokens: 1000, outputTokens: 200, cachedTokens: 100, write30mTokens: 0, write12hTokens: 0, serviceTier: "default", fileSearchCalls: 0 });
  assert.equal(b.costNanoUsd, 900 * 100 + 100 * 10 + 200 * 500);
  assert.ok(reserveLunaBudget(5000, 1600, 0) > b.costNanoUsd);
  assert.throws(() => calculateLunaCost({ inputTokens: 1, outputTokens: 0, cachedTokens: 5, write30mTokens: 0, write12hTokens: 0, serviceTier: "default", fileSearchCalls: 0 }));
});

test("lịch sử hội thoại giữ đề bài đầu tiên", () => {
  const history = [{ role: "user" as const, content: "ĐỀ" }, ...Array.from({ length: 40 }, (_, i) => ({ role: (i % 2 ? "user" : "assistant") as "user" | "assistant", content: `m${i}` }))];
  const out = selectTutorHistory(history, 24000, 10);
  assert.equal(out.messages[0].content, "ĐỀ");
  assert.equal(out.omitted, true);
  assert.equal(tutorReasoningEffort({ question: "Xin chào", grade: 7 }), "none");
  assert.equal(tutorReasoningEffort({ question: "Giải x^2-5x+6=0", grade: 9 }), "low");
});

test("gọi thẳng OpenAI (không qua proxy Supabase của CRM), khóa lấy từ env", async () => {
  const saved = { ...process.env };
  process.env.OPENAI_API_KEY = "test-key-not-real";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  delete process.env.OPENAI_BASE_URL;
  const realFetch = globalThis.fetch;
  const calls: { url: string; auth: string | null; proxyKey: string | null }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    calls.push({ url: String(url), auth: h.get("Authorization"), proxyKey: h.get("x-openai-key") });
    return Response.json({ results: [{ flagged: false, categories: {} }] });
  }) as typeof fetch;
  try {
    const r = await moderateTutorInput({ text: "1+1" });
    assert.equal(r.flagged, false);
    assert.equal(calls[0].url, "https://api.openai.com/v1/moderations");
    assert.equal(calls[0].auth, "Bearer test-key-not-real");
    assert.equal(calls[0].proxyKey, null);
  } finally {
    globalThis.fetch = realFetch;
    process.env = saved;
  }
});

test("migration không còn schema CRM, thông tin ngân hàng hay thanh toán", () => {
  const dir = join(ROOT, "supabase/migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  assert.deepEqual(files.map((f) => f.slice(0, 4)), ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008", "0009", "0010"]);
  const sql = files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
  assert.doesNotMatch(sql, new RegExp(["crm_" + "thay_vinh", "legacy_auth_users", "account_number", "ai_billing_payments", "settle_payment"].join("|")));
  assert.match(sql, /create table if not exists public\.ai_conversations/);
  assert.match(sql, /create table if not exists public\.ai_teaching_agents/);
});

test("máy quét bí mật bắt được mẫu nhạy cảm và gói hiện sạch", () => {
  const out = execFileSync("bash", ["scripts/scan-secrets.sh"], { cwd: ROOT, encoding: "utf8" });
  assert.match(out, /SCAN: PASS/);
  const tmp = mkdtempSync(join(ROOT, "tmp-scan-"));
  try {
    writeFileSync(join(tmp, "leak.txt"), "token=" + "ey" + "JhbGciOiJIUzI1NiIsInR5cCI6\nstk 09" + "12345678\n");
    let failed = false;
    try { execFileSync("bash", ["scripts/scan-secrets.sh"], { cwd: ROOT, encoding: "utf8" }); } catch { failed = true; }
    assert.equal(failed, true);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
