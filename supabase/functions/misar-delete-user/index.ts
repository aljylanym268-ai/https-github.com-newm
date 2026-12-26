// =====================================================================
// MISAR SYSTEMS — Edge Function: misar-delete-user
// حذف حقيقي نهائي لمستخدم (عميل/بائع/مندوب) من نظام Supabase Auth
// + حذف صفه من user_data.
// =====================================================================
// سبب وجود هذه الدالة:
//   العميل الحقيقي يعيش في جدول auth.users (يديره GoTrue)، والـ anon key
//   لا يملك صلاحية حذفه. الحل الوحيد هو Edge Function تستخدم
//   SUPABASE_SERVICE_ROLE_KEY عبر auth.admin.deleteUser().
//
// الأمان:
//   • الدالة تتطلب رأس Authorization الخاص بجلسة المستخدم صاحب
//     الصلاحية (المؤسس / المدير العام) ونتحقق منها بأنفسنا.
//   • نقبل الحذف فقط إذا كان طالب الحذف:
//       1) مؤسس (account_type = 'founder') في user_data، أو
//       2) مدير عام (account_type = 'general_manager') في user_data.
//   • لا يُسمح بحذف المؤسسين أو المديرين العامين.
//
// الطلب:
//   POST /functions/v1/misar-delete-user
//   Headers: Authorization: Bearer <access_token>
//   Body: { "user_id": "uuid-of-target" }
//
// النشر:
//   supabase functions deploy misar-delete-user --project-ref wwojtkxwmgkrudtevbcb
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
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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

serve(async (req) => {
  currentCors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: currentCors });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return json({ ok: false, error: "server_config" }, 500);
    }

    const body = await req.json().catch(() => ({} as Record<string, unknown>));
    const targetUserId = String(body.user_id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
      return json({ ok: false, error: "invalid_user_id" }, 400);
    }

    // ---------- التحقق من هوية طالب الحذف ----------
    const authHeader = req.headers.get("Authorization") || "";
    const accessToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!accessToken) return json({ ok: false, error: "unauthorized" }, 401);

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

    const { data: userData, error: userErr } = await admin.auth.getUser(accessToken);
    if (userErr || !userData?.user) {
      return json({ ok: false, error: "unauthorized", message: "جلسة غير صالحة." }, 401);
    }
    const requesterId = userData.user.id;

    // صلاحيات: مؤسس أو مدير عام فقط
    const { data: requesterRow, error: requesterErr } = await admin
      .from("user_data")
      .select("id, account_type, status")
      .eq("id", requesterId)
      .maybeSingle();
    if (requesterErr || !requesterRow) {
      return json({ ok: false, error: "forbidden", message: "لا تملك صلاحية الحذف." }, 403);
    }
    const allowedTypes = ["founder", "general_manager"];
    if (!allowedTypes.includes(String(requesterRow.account_type))) {
      return json({ ok: false, error: "forbidden", message: "لا تملك صلاحية الحذف." }, 403);
    }

    // حماية: لا يمكن حذف مؤسس/مدير عام، ولا نفسه
    if (targetUserId === requesterId) {
      return json({ ok: false, error: "self_delete", message: "لا يمكنك حذف حسابك الحالي." }, 400);
    }
    const { data: targetRow, error: targetErr } = await admin
      .from("user_data")
      .select("id, account_type, status")
      .eq("id", targetUserId)
      .maybeSingle();
    if (targetErr || !targetRow) {
      return json({ ok: false, error: "not_found", message: "العميل غير موجود." }, 404);
    }
    const targetType = String(targetRow.account_type);
    if (["founder", "general_manager"].includes(targetType)) {
      return json({ ok: false, error: "protected_account", message: "لا يمكن حذف هذا الحساب." }, 403);
    }

    // ---------- الحذف الحقيقي ----------
    // 1) حذف الصفوف التابعة أولاً (تجنب أي مفاتيح أجنبية تحجب الحذف)
    const childTables = [
      "push_subscriptions",
      "account_credentials",
      "cart_items",
    ];
    for (const t of childTables) {
      try {
        await admin.from(t).delete().eq("user_id", targetUserId);
      } catch (_) { /* الجدول قد لا يكون موجوداً — تجاهل */ }
    }

    // 2) حذف صف user_data
    const { error: rowDelErr } = await admin
      .from("user_data")
      .delete()
      .eq("id", targetUserId);
    if (rowDelErr) {
      console.error("user_data delete error:", rowDelErr.message);
      return json({ ok: false, error: "delete_row_failed", message: "تعذر حذف بيانات العميل." }, 500);
    }

    // 3) حذف الحساب الحقيقي من auth.users (الحذف الحقيقي)
    const { error: authDelErr } = await admin.auth.admin.deleteUser(targetUserId);
    if (authDelErr) {
      console.error("auth delete error:", authDelErr.message);
      return json({ ok: false, error: "delete_auth_failed", message: "تعذر حذف الحساب من نظام المصادقة." }, 500);
    }

    return json({ ok: true, message: "تم حذف العميل نهائياً." });
  } catch (e) {
    console.error("misar-delete-user error:", e);
    return json({ ok: false, error: "server_error", message: "حدث خطأ. حاول لاحقاً." }, 500);
  }
});
