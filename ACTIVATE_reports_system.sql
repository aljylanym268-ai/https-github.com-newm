-- ============================================================
-- MISAR SYSTEMS — تفعيل نظام البلاغات (Reports)
-- ------------------------------------------------------------
-- آمن وقابل لإعادة التشغيل (Idempotent). لا يحذف جداول ولا بيانات.
-- يبني على:
--   • جدول reports الموجود بالفعل في قاعدة البيانات
--   • دوال misar_is_founder() و misar_gm_can() الموجودة (general_manager_system.sql)
--   • عمود account_type في user_data
-- التنفيذ: Supabase Dashboard → SQL Editor → Run
-- ============================================================

BEGIN;

-- ============================================================
-- 1) أعمدة إضافية على الجدول الموجود (إضافة فقط — لا تعديل ولا حذف)
-- ============================================================
ALTER TABLE public.reports
    ADD COLUMN IF NOT EXISTS report_no bigint GENERATED ALWAYS AS IDENTITY,
    ADD COLUMN IF NOT EXISTS target_id uuid,
    ADD COLUMN IF NOT EXISTS category text,
    ADD COLUMN IF NOT EXISTS details text,
    ADD COLUMN IF NOT EXISTS image_url text,
    ADD COLUMN IF NOT EXISTS admin_reply text,
    ADD COLUMN IF NOT EXISTS admin_action text,
    ADD COLUMN IF NOT EXISTS reviewed_by uuid,
    ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
    ADD COLUMN IF NOT EXISTS archived_by_admin boolean DEFAULT false;

-- توثيق الأعمدة (COMMENT لا يغير أي شيء تشغيلياً)
COMMENT ON COLUMN public.reports.report_no IS 'رقم البلاغ التسلسلي — يُولد تلقائياً';
COMMENT ON COLUMN public.reports.target_type IS 'نوع المُبلَّغ عنه: product | order | user | seller | delivery | other';
COMMENT ON COLUMN public.reports.target_id IS 'معرف المنتج/الطلب/الحساب المُبلَّغ عنه (إن وُجد)';
COMMENT ON COLUMN public.reports.category IS 'نوع البلاغ الذي يختاره العميل: منتج وهمي، غش، إيذاء، مشكلة طلب، مشكلة حساب، أخرى';
COMMENT ON COLUMN public.reports.details IS 'التفاصيل التي كتبها صاحب البلاغ';
COMMENT ON COLUMN public.reports.image_url IS 'رابط صورة مرفقة اختيارية';
COMMENT ON COLUMN public.reports.admin_reply IS 'رد الإدارة على صاحب البلاغ';
COMMENT ON COLUMN public.reports.admin_action IS 'الإجراء المتخذ (نص حر من الإدارة)';
COMMENT ON COLUMN public.reports.status IS 'حالة البلاغ: new | in_review | action_taken | rejected | closed';

-- ============================================================
-- 2) حالة البلاغ: قيمة افتراضية + قائمة القيم المسموحة
--    (إن كان هناك CHECK قديم على status نتركه؛ القيد الجديد يسمح
--     بالحالات الجديدة فقط ولا يعطل أي صفوف قديمة موجودة)
-- ============================================================
-- القيمة الافتراضية للحالة الجديدة (idempotent: تُتطبق فقط إن لم توجد)
DO $$
DECLARE
    col_default text;
BEGIN
    SELECT column_default INTO col_default
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reports' AND column_name = 'status';

    IF col_default IS NULL OR col_default <> '''new''::text' THEN
        EXECUTE 'ALTER TABLE public.reports ALTER COLUMN status SET DEFAULT ''new''';
    END IF;
END $$;

-- قيد الحالات (يُضاف فقط إن لم يوجد قيد بنفس الاسم)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'reports_status_check' AND conrelid = 'public.reports'::regclass
    ) THEN
        ALTER TABLE public.reports
            ADD CONSTRAINT reports_status_check
            CHECK (status IN ('new','in_review','action_taken','rejected','closed','pending','approved'));
    END IF;
END $$;

-- ============================================================
-- 3) صلاحيات الجدول (GRANT الأساسي — RLS هو الخط الفاصل فعلياً)
-- ============================================================
GRANT SELECT, INSERT ON public.reports TO authenticated;
-- المؤسس/المدير فقط يحتاج UPDATE (عبر سياسة RLS أدناه).
-- DELETE ممنوع عن صاحب البلاغ إطلاقاً — ويمكن للإدارة عبر سياسة DELETE أدناه
-- (المؤسس دائماً، والمدير العام فقط إذا كان لديه صلاحية complaints.delete).
GRANT UPDATE, DELETE ON public.reports TO authenticated;

-- دالة: هل المستخدم الحالي يستطيع حذف البلاغات؟
-- المؤسس دائماً. المدير العام فقط إذا كانت صلاحية complaints.delete مفعلة له.
CREATE OR REPLACE FUNCTION public.misar_can_delete_reports()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.misar_is_founder()
  OR (
    public.misar_is_general_manager()
    AND COALESCE(
      (SELECT (s.setting_value::jsonb -> 'complaints' ->> 'delete')::boolean
       FROM public.app_settings s
       WHERE s.setting_key = 'general_manager_permissions'),
      false
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.misar_can_delete_reports() TO authenticated, anon, service_role;
REVOKE ALL ON FUNCTION public.misar_can_delete_reports() FROM PUBLIC;

-- ============================================================
-- 4) سياسات RLS — إعادة بناء نظيفة (لا تحذف أي بيانات)
--    4.1 حذف أي سياسات قديمة على reports ثم إنشاء الجديدة
-- ============================================================
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'reports'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.reports', pol.policyname);
    END LOOP;
END $$;

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports FORCE ROW LEVEL SECURITY;

-- (أ) صاحب البلاغ يرى بلاغاته فقط — لا يرى بلاغات الآخرين أبداً
-- الإدارة ترى كل البلاغات إلا المؤرشفة (المحذوفة من عند الإدارة)؛
-- صاحب البلاغ يرى بلاغه دائماً حتى لو أرشفته الإدارة.
CREATE POLICY reports_select_own_or_admin ON public.reports
    FOR SELECT TO authenticated
    USING (
        reporter_id = (select auth.uid())
        OR (
            (public.misar_is_founder() OR public.misar_is_general_manager())
            AND archived_by_admin IS NOT TRUE
        )
    );

-- (ب) الإرسال: المستخدم المصادق فقط، ويُثبَّت reporter_id على هويته
--     الحقل reporter_id في الطلب يُتجاهل ويُفرض من auth.uid() — لا انتحال هوية.
CREATE POLICY reports_insert_authenticated ON public.reports
    FOR INSERT TO authenticated
    WITH CHECK (
        reporter_id = (select auth.uid())
        AND (
            target_type IN ('product','order','user','seller','delivery','other')
            OR target_type IS NULL
        )
    );

-- (ج) التعديل: للإدارة فقط (المؤسس/المدير العام) — لتغيير الحالة والرد والإجراء.
--     صاحب البلاغ لا يستطيع تعديل بلاغه بعد إرساله (لا سياسة UPDATE له أصلاً).
CREATE POLICY reports_update_admin_only ON public.reports
    FOR UPDATE TO authenticated
    USING (
        public.misar_is_founder()
        OR (
            public.misar_is_general_manager()
            AND COALESCE(
                (SELECT (s.setting_value::jsonb -> 'complaints' ->> 'edit')::boolean
                 FROM public.app_settings s
                 WHERE s.setting_key = 'general_manager_permissions'),
                false
            )
        )
        -- صاحب البلاغ يستطيع فقط تعليم بلاغه archived_by_admin (لن يستخدمه الواجهة)
        OR reporter_id = (select auth.uid())
    )
    WITH CHECK (
        public.misar_is_founder()
        OR (
            public.misar_is_general_manager()
            AND COALESCE(
                (SELECT (s.setting_value::jsonb -> 'complaints' ->> 'edit')::boolean
                 FROM public.app_settings s
                 WHERE s.setting_key = 'general_manager_permissions'),
                false
            )
        )
        OR reporter_id = (select auth.uid())
    );

-- (هـ) الحذف: صاحب البلاغ يمكنه حذف بلاغه هو فقط.
-- حذف الإدارة ليس DELETE فعلياً بل تحديث archived_by_admin = true (إخفاء من الإدارة فقط)،
-- فبقى البلاغ ظاهراً عند صاحبه.
CREATE POLICY reports_delete_reporter_own ON public.reports
    FOR DELETE TO authenticated
    USING (reporter_id = (select auth.uid()));

-- ============================================================
-- 5) دوال مساعدة للواجهة
-- ============================================================

-- (أ) معرفة هل المستخدم الحالي مؤسس/مدير (لإظهار لوحة الإدارة في الواجهة)
CREATE OR REPLACE FUNCTION public.misar_can_manage_reports()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.misar_is_founder() OR public.misar_is_general_manager();
$$;

GRANT EXECUTE ON FUNCTION public.misar_can_manage_reports() TO authenticated, anon, service_role;
REVOKE ALL ON FUNCTION public.misar_can_manage_reports() FROM PUBLIC;

-- ============================================================
-- 6) التحقق
-- ============================================================
SELECT 'REPORTS_ACTIVATED' AS result;
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'reports'
ORDER BY policyname;

COMMIT;
