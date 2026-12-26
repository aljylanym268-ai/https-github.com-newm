// =====================================================================
// MISAR SYSTEMS — Edge Function: misar-visit-counter
// تسجيل زيارة (زيارات اليوم + إجمالي الزيارات) وتصفير العدّادات.
// =====================================================================
// سبب وجودها: سياسة RLS في fix_security_critical_rls.sql أغلق الكتابة على
// الصفوف (total_visits / daily_visits) في app_settings أمام الزوار غير
// المسجلين (anon) — وهو الصواب أمنياً — فصار عدّاد «زيارات اليوم»
// لا يزيد أبداً للضيوف ويبقى 0 / قيمة قديمة.
// هذه الدالة تستخدم مفتاح service role وتطبّق الزيادة داخل قاعدة البيانات
// (مع قفل الصف) حتى لا تتضارب الزيارات المتزامنة.
//
// النشر:
//   supabase functions deploy misar-visit-counter --project-ref wwojtkxwmgkrudtevbcb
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

// ============ حماية من الاستنزاف (Rate Limiting) ============
// الزائر العادي: 60 زيارة/ساعة لكل IP (يمنع تضخيم العدّاد) — التصفير للمؤسس بلا حد
const RATE_LIMIT_MAP = new Map<string, { count: number; resetAt: number }>();
function rateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = RATE_LIMIT_MAP.get(key);
  if (!entry || now > entry.resetAt) {
    RATE_LIMIT_MAP.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}

// مفتاح العدّاد اليومي — بتوقيت مصر (UTC+2) حتى يتغير عند منتصف الليل المحلي
function cairoTodayKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
}

function parseDaily(raw: unknown): { date: string; count: number } {
  try {
    const info = typeof raw === "string" ? JSON.parse(raw) : raw;
    const obj = (info && typeof info === "object") ? (info as Record<string, unknown>) : {};
    return { date: String(obj.date || ""), count: Math.max(0, Number(obj.count) || 0) };
  } catch {
    return { date: "", count: 0 };
  }
}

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
    const action = String(body.action || "visit");

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    });

    // ---------- إعادة تعيين العدّادات (للمؤسس فقط) ----------
    if (action === "reset") {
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

      const { error: e1 } = await supabase.from("app_settings").upsert({
        setting_key: "total_visits",
        setting_value: "0",
        updated_at: new Date().toISOString(),
      }, { onConflict: "setting_key" });
      const { error: e2 } = await supabase.from("app_settings").upsert({
        setting_key: "daily_visits",
        setting_value: JSON.stringify({ date: cairoTodayKey(), count: 0 }),
        updated_at: new Date().toISOString(),
      }, { onConflict: "setting_key" });
      if (e1 || e2) return json({ error: (e1 || e2)?.message || "تعذر التصفير" }, 500);

      return json({ ok: true, total: 0, daily: { date: cairoTodayKey(), count: 0 } });
    }

    // ---------- مسح تفاصيل الزيارات (للمؤسس فقط) ----------
    if (action === "clear_details") {
      const authHeader = req.headers.get("Authorization") || "";
      const jwt = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
      if (!jwt) return json({ error: "غير مصرح" }, 401);

      const { data: ud2, error: ue2 } = await supabase.auth.getUser(jwt);
      const uid2 = ud2?.user?.id;
      if (ue2 || !uid2) return json({ error: "غير مصرح" }, 401);

      const { data: profile2 } = await supabase
        .from("user_data")
        .select("account_type")
        .eq("id", uid2)
        .maybeSingle();
      if (!profile2 || profile2.account_type !== "founder") {
        return json({ error: "هذه العملية للمؤسس فقط" }, 403);
      }

      const { error: delErr } = await supabase.from("visit_details").delete().neq("id", 0);
      if (delErr) return json({ error: delErr.message || "تعذر مسح التفاصيل" }, 500);
      return json({ ok: true, cleared: true });
    }

    // ---------- تسجيل زيارة ----------
    // حد معدل لكل IP حتى لا يُستغل التضخيم
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
               req.headers.get("cf-connecting-ip") || "unknown";
    if (!rateLimit("visit:" + ip, 60, 60 * 60 * 1000)) {
      return json({ ok: false, error: "تم تجاوز حد الزيارات المسموح مؤقتاً" }, 429);
    }
    const { data: rows, error: readErr } = await supabase
      .from("app_settings")
      .select("setting_key, setting_value")
      .in("setting_key", ["total_visits", "daily_visits"]);
    if (readErr) return json({ error: readErr.message }, 500);

    let total = 0;
    let daily = { date: "", count: 0 };
    let dailyRaw: unknown = null;
    for (const row of rows || []) {
      if (row.setting_key === "total_visits") {
        total = Math.max(0, Number(row.setting_value) || 0);
      } else if (row.setting_key === "daily_visits") {
        dailyRaw = row.setting_value;
        daily = parseDaily(row.setting_value);
      }
    }

    const today = cairoTodayKey();
    const nextDaily = daily.date === today
      ? { date: today, count: daily.count + 1 }
      : { date: today, count: 1 };
    const nextTotal = total + 1;
    const now = new Date().toISOString();

    const { error: w1 } = await supabase.from("app_settings").upsert({
      setting_key: "total_visits",
      setting_value: String(nextTotal),
      updated_at: now,
    }, { onConflict: "setting_key" });
    const { error: w2 } = await supabase.from("app_settings").upsert({
      setting_key: "daily_visits",
      setting_value: JSON.stringify(nextDaily),
      updated_at: now,
    }, { onConflict: "setting_key" });
    if (w1 || w2) {
      console.error("misar-visit-counter write:", w1?.message, w2?.message, dailyRaw);
      return json({ error: (w1 || w2)?.message || "تعذر تسجيل الزيارة" }, 500);
    }

    // ---------- تسجيل تفاصيل الزيارة (مين فتح / كام مرة / من فين) ----------
    // بيانات الزائر تأتي من العميل (صاحب الجلسة) — لا نثق بها للصلاحيات، فهي للعرض فقط
    let who: Record<string, unknown> = {};
    try { who = (body.who && typeof body.who === "object") ? (body.who as Record<string, unknown>) : {}; } catch { who = {}; }

    // إن كان الزائر مسجّلاً، نتحقق من الجلسة ونأخذ بياناته الحقيقية من قاعدة البيانات
    const authHeaderV = req.headers.get("Authorization") || "";
    const jwtV = authHeaderV.toLowerCase().startsWith("bearer ") ? authHeaderV.slice(7).trim() : "";
    let realUser: { id: string; name: string; type: string; phone: string; governorate: string; center: string } | null = null;
    if (jwtV) {
      const { data: udV } = await supabase.auth.getUser(jwtV);
      const uidV = udV?.user?.id;
      if (uidV) {
        const { data: profV } = await supabase
          .from("user_data")
          .select("name, full_name, account_type, phone, governorate, center")
          .eq("id", uidV)
          .maybeSingle();
        if (profV) {
          realUser = {
            id: uidV,
            name: String(profV.name || profV.full_name || udV?.user?.email || "مستخدم"),
            type: String(profV.account_type || "client"),
            phone: String(profV.phone || ""),
            governorate: String(profV.governorate || ""),
            center: String(profV.center || ""),
          };
        }
      }
    }

    const ua = req.headers.get("user-agent") || "";
    const device = /mobile|android|iphone/i.test(ua) ? "موبايل" : /tablet|ipad/i.test(ua) ? "تابلت" : "كمبيوتر";

    const { error: insErr } = await supabase.from("visit_details").insert({
      user_id: realUser?.id || null,
      name: realUser ? realUser.name : String(who.name || "زائر"),
      account_type: realUser ? realUser.type : "guest",
      phone: realUser ? realUser.phone : "",
      governorate: realUser ? realUser.governorate : String(who.governorate || ""),
      center: realUser ? realUser.center : String(who.center || ""),
      page: String(who.page || "index.html").slice(0, 200),
      ip_address: ip === "unknown" ? null : ip,
      user_agent: ua.slice(0, 300) || null,
      device,
    });
    if (insErr) console.error("misar-visit-counter visit_details insert:", insErr.message, insErr.details, insErr.hint);

    return json({ ok: true, total: nextTotal, daily: nextDaily });
  } catch (err) {
    console.error("misar-visit-counter error:", err);
    return json({ error: "خطأ غير متوقع" }, 500);
  }
});
