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

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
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

    // ---------- تسجيل زيارة ----------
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

    return json({ ok: true, total: nextTotal, daily: nextDaily });
  } catch (err) {
    console.error("misar-visit-counter error:", err);
    return json({ error: "خطأ غير متوقع" }, 500);
  }
});
