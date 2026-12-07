// Supabase Edge Function: misar-ai
// تستخدم Google Gemini عبر السر GEMINI_API_KEY
// نشرها بـ: supabase functions deploy misar-ai
//
// وضع المؤس (mode: "founder"):
// لا يُقبل إلا إذا كان توكن المستخدم صالحاً وكان account_type = founder أو admin
// في جدول user_data. التحقق يتم على الخادم بمفتاح service role، فلا يمكن
// للمستخدم انتحال دور المؤس من المتصفح.
// ضبط السر: supabase secrets set GEMINI_API_KEY=AQ...
// @ts-ignore
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" }});

// ============ حماية من الاستنزاف (Rate Limiting) ============
// مخزنة في الذاكرة لكل instance (بدون قاعدة بيانات) — تعتمد على نافذة ساعة
const RATE_LIMIT_MAP = new Map<string, { count: number; resetAt: number }>();

/** يعيد true إن كان مسموحاً، ويضيف عدّاد جديد. المفتاح مثل "ip:1.2.3.4" أو "user:uuid" */
function rateLimit(key: string, maxRequests: number): boolean {
  const HOUR = 60 * 60 * 1000;
  const now = Date.now();
  const entry = RATE_LIMIT_MAP.get(key);
  if (!entry || now > entry.resetAt) {
    RATE_LIMIT_MAP.set(key, { count: 1, resetAt: now + HOUR });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}

// تنظيف دوري للمفاتيح القديمة (كل 5 دقائق) لمنع تضخم الذاكرة
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of RATE_LIMIT_MAP.entries()) {
    if (now > v.resetAt) RATE_LIMIT_MAP.delete(k);
  }
}, 5 * 60 * 1000);

/** يتحقق من أن صاحب التوكن مستخدم حقيقي مسجّل الدخول (التحقق على الخادم). */
async function verifyAuthUser(req: Request): Promise<string | null> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return null;

  try {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: userData, error } = await admin.auth.getUser(token);
    if (error || !userData?.user) return null;
    return userData.user.id;
  } catch {
    return null;
  }
}

/** يتحقق من أن صاحب التوكن مؤسس/مدير فعلاً (التحقق على الخادم). */
async function verifyFounderRole(req: Request): Promise<boolean> {
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    console.error("verifyFounderRole: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing");
    return false;
  }

  try {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) {
      console.error("verifyFounderRole: invalid token", userErr?.message);
      return false;
    }
    const { data: row, error: rowErr } = await admin
      .from("user_data")
      .select("account_type")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (rowErr) {
      console.error("verifyFounderRole: user_data read failed", rowErr.message);
      return false;
    }
    return row?.account_type === "founder" || row?.account_type === "admin";
  } catch (e) {
    console.error("verifyFounderRole error:", e);
    return false;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "GEMINI_API_KEY is not configured" }), { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  }

  // تجربة عدة نماذج بالترتيب حتى ينجح أحدها
  const MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];

  // حدود صارمة على حجم الطلب لمنع استنزاف المفتاح (cost-abuse)
  const MAX_MESSAGES = 20;
  const MAX_CONTENT_CHARS = 8000;

  try {
    const reqBody = await req.json();
    let messages = reqBody?.messages;
    const mode = reqBody?.mode;
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages is required" }), { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }

    // وضع المؤس: لا يُسمح به إلا لمؤس/مدير حقي وفقاً لجدول user_data
    if (mode === "founder" && !(await verifyFounderRole(req))) {
      return json({ error: "founder mode not allowed" }, 403);
    }

    // تحديد حجم الرسائل قبل أي معالجة (حماية من استنزاف المفتاح)
    if (messages.length > MAX_MESSAGES) messages = messages.slice(-MAX_MESSAGES);
    messages = messages.map((m: { role: string; content: string }) => ({
      role: String(m?.role || "user"),
      content: String(m?.content || "").slice(0, MAX_CONTENT_CHARS),
    }));

    // وضع مساعد صياغة الطلبات (قسم MISAR TECH)
    // يفرض نتيجة JSON منظمة — متاح للزائر غير المسجل أيضاً لكن بحصة صغيرة لكل IP
    // (منع استنزاف المفتاح: مسجل 30/ساعة، زائر مجهول 8/ساعة لكل IP)
    if (mode === "request-assistant") {
      const userId = await verifyAuthUser(req);
      if (!userId) {
        // حصة الزائر المجهول: 8 طلبات/ساعة لكل IP
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
                   req.headers.get("cf-connecting-ip") || "unknown";
        if (!rateLimit("ip:" + ip, 8)) {
          return json({ error: "عدد المحاولات المسموح انتهى، سجّل حساباً أو حاول بعد ساعة" }, 429);
        }
      } else {
        // حصة المستخدم المسجل: 30 طلب/ساعة
        if (!rateLimit("user:" + userId, 30)) {
          return json({ error: "وصلت للحد الأقصى، حاول بعد ساعة" }, 429);
        }
      }
      const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
      const contents = messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
      const aiBody: Record<string, unknown> = {
        contents,
        generationConfig: { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: "application/json" },
      };
      if (sys) aiBody.systemInstruction = { parts: [{ text: sys }] };
      let lastAssistantErr = "";
      for (const model of MODELS) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aiBody) }
        );
        if (res.ok) {
          const data = await res.json();
          const reply = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim() ?? null;
          return json({ reply });
        }
        lastAssistantErr = await res.text();
        console.error(`Gemini assistant error (${model}):`, lastAssistantErr);
      }
      return json({ error: "AI provider error", details: lastAssistantErr.slice(0, 500) }, 502);
    }

    // تحويل صيغة OpenAI إلى صيغة Gemini
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const body: Record<string, unknown> = {
      contents,
      generationConfig: { temperature: 0.5, maxOutputTokens: 2048 },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };

    let lastErr = "";
    for (const model of MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const reply = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("").trim() ?? null;
        return new Response(JSON.stringify({ reply }), { headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
      }
      lastErr = await res.text();
      console.error(`Gemini error (${model}):`, lastErr);
    }
    return new Response(JSON.stringify({ error: "AI provider error", details: lastErr.slice(0, 500) }), { status: 502, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("misar-ai error:", e);
    return new Response(JSON.stringify({ error: "Internal error" }), { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  }
});
