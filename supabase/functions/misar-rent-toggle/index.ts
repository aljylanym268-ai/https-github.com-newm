// =====================================================================
// MISAR SYSTEMS — Edge Function: misar-rent-toggle
// فتح/غلق قسم MISAR RENT (العقارات والإيجارات) — المؤسس فقط.
// =====================================================================
// سبب وجودها: كتابة app_settings مقيّدة بـ RLS (المؤسس فقط، وكمان بعض
// السياسات تحمي مفاتيح معينة). بعمل upsert من هنا بمفتاح service role
// نضمن إن الزر في لوحة المؤسس يشتغل فعلاً مهما كانت سياسات RLS.
//
// النشر:
//   supabase functions deploy misar-rent-toggle --project-ref wwojtkxwmgkrudtevbcb
// =====================================================================

// @ts-ignore
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";
// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

// ============ CORS (Allowlist) ============
const ALLOWED_ORIGINS = new Set<string>([
  "https://www.misarsystems.cloud",
  "https://misarsystems.cloud",
]);
function corsHeadersFor(req: Request): Record<string, string> {
  const origin = (req.headers.get("Origin") || "").trim();
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowOrigin = ALLOWED_ORIGINS.has(origin) || isLocal ? origin : "https://www.misarsystems.cloud";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
}
let currentCors: Record<string, string> = {};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...currentCors },
  });
}

const SETTING_KEY = "misar_rent_closed";

serve(async (req) => {
  currentCors = corsHeadersFor(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: currentCors });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return json({ error: "Server configuration error" }, 500);
    }

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { body = {}; }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    // ---------- قراءة الحالة (متاحة للجميع) ----------
    if (body.action === "get") {
      const { data, error } = await supabase
        .from("app_settings")
        .select("setting_value")
        .eq("setting_key", SETTING_KEY)
        .maybeSingle();
      if (error) return json({ error: error.message }, 500);
      const val = data ? data.setting_value : null;
      const closed = val === true || val === "true" || val === "1";
      return json({ ok: true, closed });
    }

    // ---------- تعيين الحالة (المؤسس فقط) ----------
    if (body.action === "set") {
      const authHeader = req.headers.get("Authorization") || "";
      const jwt = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
      if (!jwt) return json({ error: "غير مصرح" }, 401);

      const { data: userData, error: userErr } = await supabase.auth.getUser(jwt);
      const uid = userData?.user?.id;
      if (userErr || !uid) return json({ error: "غير مصرح" }, 401);

      const { data: profile } = await supabase
        .from("user_data")
        .select("account_type")
        .eq("id", uid)
        .maybeSingle();
      if (!profile || profile.account_type !== "founder") {
        return json({ error: "هذه العملية للمؤسس فقط" }, 403);
      }

      const closed = body.closed === true || body.closed === "true" || body.closed === 1;
      const { error: wErr } = await supabase.from("app_settings").upsert({
        setting_key: SETTING_KEY,
        setting_value: String(closed),
        updated_at: new Date().toISOString(),
      }, { onConflict: "setting_key" });
      if (wErr) return json({ error: wErr.message }, 500);

      return json({ ok: true, closed });
    }

    return json({ error: "إجراء غير معروف" }, 400);
  } catch (err) {
    console.error("misar-rent-toggle error:", err);
    return json({ error: "خطأ غير متوقع" }, 500);
  }
});
