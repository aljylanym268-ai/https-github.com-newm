-- ============================================================
-- MISAR SYSTEMS — حفظ موافقة المستخدم على سياسة الخصوصية
-- ------------------------------------------------------------
-- عمودان على user_data الموجود (إضافة فقط — لا حذف ولا تعديل بيانات)
-- التنفيذ: Supabase Dashboard → SQL Editor → Run (مرة واحدة)
-- ============================================================

BEGIN;

-- 1) الأعمدة
ALTER TABLE public.user_data
    ADD COLUMN IF NOT EXISTS privacy_policy_agreed_at timestamptz,
    ADD COLUMN IF NOT EXISTS privacy_policy_version text DEFAULT NULL;

COMMENT ON COLUMN public.user_data.privacy_policy_agreed_at IS 'تاريخ ووقت موافقة المستخدم على سياسة الخصوصية';
COMMENT ON COLUMN public.user_data.privacy_policy_version IS 'نسخة السياسة التي وافق عليها (مثال: 2026-12-03)';

-- 2) الصلاحيات — المستخدم يحدّث عمودي الموافقة على صفه هو فقط
GRANT SELECT, UPDATE ON public.user_data TO authenticated;

-- سياسة تحديث آمنة (إذا وُجدت سياسة UPDATE عامة سابقاً تبقى — لا نحذف شيئاً؛
-- نضيف سياسة محدودة فقط إذا لم توجد أي سياسة UPDATE على الجدول)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'user_data' AND cmd = 'UPDATE'
    ) THEN
        CREATE POLICY user_data_update_self ON public.user_data
            FOR UPDATE TO authenticated
            USING (id = (select auth.uid()))
            WITH CHECK (id = (select auth.uid()));
    END IF;
END $$;

-- 3) التحقق
SELECT 'PRIVACY_CONSENT_ACTIVATED' AS result;
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema='public' AND table_name='user_data'
  AND column_name LIKE 'privacy_policy%';

COMMIT;
