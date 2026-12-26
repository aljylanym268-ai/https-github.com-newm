-- =====================================================================
-- MISAR SYSTEMS — Hardening migration (2026-12-26)
-- شغّل هذا الملف في Supabase Dashboard → SQL Editor بصلاحية مدير.
--
-- ماذا يفعل:
--  1) يزيل نهائياً جدول account_credentials (كلمات المرور النصية الصريحة)
--  2) يقيّد app_settings: الزوار يرون الإعدادات العامة فقط (بدون العمولات والرسوم)
--  3) يمنع anon نهائياً من القراءة على founder_settings و returns و user_data
--  4) يمنع anon نهائياً من الكتابة في app_settings (عدادات الزيارات تُدار عبر Edge Function)
--  5) يفرض أن كلمة مرور المستخدم تُدار في auth.users فقط (لا storage نصي)
--  6) فحص: يطبع أي سياسة anon متبقية لمراجعتها
--
-- آمن لإعادة التشغيل (Idempotent). لا يحذف بيانات مستخدمين.
-- =====================================================================

BEGIN;

-- ============================================================
-- 1) حذف جدول كلمات المرور النصية الصريحة نهائياً
-- ============================================================
DROP TABLE IF EXISTS public.account_credentials CASCADE;

-- ============================================================
-- 2) app_settings — قراءة عامة للإعدادات العامة فقط
-- ============================================================
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_anon_read_public" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_authenticated_read" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_select_all" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_read_all" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;

-- أ) الزوار (anon): الإعدادات العامة فقط — أي مفتاح إداري محجوب
CREATE POLICY "app_settings_anon_read_public"
ON public.app_settings
FOR SELECT
TO anon
USING (
  setting_key NOT IN (
    'deleted_governorates',
    'deleted_centers',
    'extra_centers',
    'disabled_centers',
    'seller_commission',
    'delivery_commission',
    'min_withdrawal',
    'return_fee',
    'return_window_days',
    'delivery_fee',
    'notification_settings',
    'general_manager_permissions',
    'general_manager_suspended',
    'show_passwords_to_managers'
  )
);

-- ب) المسجّلون: كل الإعدادات (الشاشات الداخلية تحتاجها)
CREATE POLICY "app_settings_authenticated_read"
ON public.app_settings
FOR SELECT
TO authenticated
USING (true);

-- ============================================================
-- 3) منع anon من الكتابة في app_settings نهائياً
--    (عدادات الزيارات تُدار عبر misar-visit-counter Edge Function)
-- ============================================================
DROP POLICY IF EXISTS "app_settings_insert_anon" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_update_anon" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_delete_anon" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_visit_counters_insert" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_visit_counters_update" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_visit_counters_update_anon" ON public.app_settings;

-- ============================================================
-- 4) منع anon نهائياً من القراءة على جداول حساسة
-- ============================================================
ALTER TABLE public.founder_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "founder_settings_read_all" ON public.founder_settings;
DROP POLICY IF EXISTS "founder_settings_select_all" ON public.founder_settings;
DROP POLICY IF EXISTS "founder_settings_public_read" ON public.founder_settings;
DROP POLICY IF EXISTS "founder_settings_read_anon" ON public.founder_settings;
DROP POLICY IF EXISTS "founder_settings_read_authenticated" ON public.founder_settings;

CREATE POLICY "founder_settings_read_authenticated"
ON public.founder_settings
FOR SELECT
TO authenticated
USING (true);

ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "returns_select_all" ON public.returns;
DROP POLICY IF EXISTS "returns_read_all" ON public.returns;
DROP POLICY IF EXISTS "Allow public read returns" ON public.returns;
DROP POLICY IF EXISTS "returns_select_anon" ON public.returns;
DROP POLICY IF EXISTS "returns_public_read" ON public.returns;

ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_data_select_anon" ON public.user_data;
DROP POLICY IF EXISTS "orders_select_anon" ON public.orders;
DROP POLICY IF EXISTS "notifications_select_anon" ON public.notifications;

-- ============================================================
-- 5) منع anon من القراءة على push_subscriptions (رموز اشتراك خاصة)
-- ============================================================
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "push_subscriptions_select_anon" ON public.push_subscriptions;
DROP POLICY IF EXISTS "push_subscriptions_select_all" ON public.push_subscriptions;

-- ============================================================
-- 6) منع anon من القراءة على whatsapp_notifications / founder_notifications
-- ============================================================
ALTER TABLE public.whatsapp_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "whatsapp_notifications_select_anon" ON public.whatsapp_notifications;
DROP POLICY IF EXISTS "whatsapp_notifications_select_all" ON public.whatsapp_notifications;

ALTER TABLE public.founder_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "founder_notifications_select_anon" ON public.founder_notifications;
DROP POLICY IF EXISTS "founder_notifications_select_all" ON public.founder_notifications;

-- ============================================================
-- 7) منع anon من القراءة على password_reset_otps (بلا سياسات = رفض للجميع)
-- ============================================================
ALTER TABLE public.password_reset_otps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "password_reset_otps_select_anon" ON public.password_reset_otps;
DROP POLICY IF EXISTS "password_reset_otps_select_authenticated" ON public.password_reset_otps;
DROP POLICY IF EXISTS "password_reset_otps_select_all" ON public.password_reset_otps;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- ============================================================
-- فحص أخير: اطبع أي سياسة SELECT مفتوحة لأي دور عام
-- (يجب أن تكون فقط للجداول العامة المقصودة مثل products)
-- ============================================================
SELECT tablename, policyname, roles
FROM pg_policies
WHERE schemaname = 'public'
  AND cmd = 'SELECT'
  AND 'anon' = ANY (roles)
ORDER BY tablename;

-- فحص: لا يوجد جدول account_credentials
SELECT to_regclass('public.account_credentials') AS account_credentials_should_be_null;
