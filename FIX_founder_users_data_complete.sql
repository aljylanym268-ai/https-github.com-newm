-- ============================================================
-- MISAR SYSTEMS: الحل الجذري لمشكلة بيانات المستخدمين في لوحة المؤسس
-- (الهاتف - البريد - كلمة المرور - المركز - المحافظة - العنوان - عدد الطلبات)
-- شغل هذا الملف مرة واحدة في Supabase SQL Editor
-- ============================================================

BEGIN;

-- ============================================================
-- 1) التأكد من دالة التحقق من المؤسس / الأدمن
-- ============================================================
CREATE OR REPLACE FUNCTION public.misar_is_founder_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_data u
    WHERE u.id = (select auth.uid())
      AND u.account_type IN ('founder', 'admin')
  );
$$;

-- ============================================================
-- 2) التأكد من جميع أعمدة جدول user_data وإصلاح البيانات بالكامل
-- ============================================================
ALTER TABLE public.user_data
    ADD COLUMN IF NOT EXISTS email text,
    ADD COLUMN IF NOT EXISTS phone text DEFAULT '',
    ADD COLUMN IF NOT EXISTS store_name text,
    ADD COLUMN IF NOT EXISTS username text,
    ADD COLUMN IF NOT EXISTS governorate text DEFAULT 'قنا',
    ADD COLUMN IF NOT EXISTS center text DEFAULT '',
    ADD COLUMN IF NOT EXISTS village text DEFAULT '',
    ADD COLUMN IF NOT EXISTS address text DEFAULT '',
    ADD COLUMN IF NOT EXISTS address_notes text DEFAULT '',
    ADD COLUMN IF NOT EXISTS last_login timestamptz;

-- مزامنة وملء كل التفاصيل (البريد، الهاتف، الاسم، المحافظة، المركز، العنوان، القرية)
-- لجميع المستخدمين الموجودين حالياً من auth.users و raw_user_meta_data
UPDATE public.user_data ud
SET
    email         = COALESCE(NULLIF(ud.email, ''), NULLIF(au.email, ''), (au.raw_user_meta_data->>'email')),
    phone         = COALESCE(NULLIF(ud.phone, ''), NULLIF(au.phone, ''), (au.raw_user_meta_data->>'phone'), ''),
    name          = COALESCE(NULLIF(ud.name, ''), (au.raw_user_meta_data->>'full_name'), (au.raw_user_meta_data->>'name'), split_part(au.email, '@', 1), 'مستخدم'),
    governorate   = COALESCE(NULLIF(ud.governorate, ''), (au.raw_user_meta_data->>'governorate'), 'قنا'),
    center        = COALESCE(NULLIF(ud.center, ''), (au.raw_user_meta_data->>'center'), (au.raw_user_meta_data->>'delivery_center'), ''),
    village       = COALESCE(NULLIF(ud.village, ''), (au.raw_user_meta_data->>'village'), ''),
    address       = COALESCE(NULLIF(ud.address, ''), (au.raw_user_meta_data->>'address'), ''),
    address_notes = COALESCE(NULLIF(ud.address_notes, ''), (au.raw_user_meta_data->>'address_notes'), ''),
    store_name    = COALESCE(NULLIF(ud.store_name, ''), (au.raw_user_meta_data->>'store_name'), (au.raw_user_meta_data->>'username'), ''),
    last_login    = COALESCE(ud.last_login, au.last_sign_in_at)
FROM auth.users au
WHERE ud.id = au.id;

-- إدخال أي مستخدم موجود في auth.users وليس له صف في user_data بكل تفاصيله
INSERT INTO public.user_data (
    id, name, email, phone, governorate, center, village, address, address_notes, store_name, account_type, status, created_at, last_login
)
SELECT
    au.id,
    COALESCE((au.raw_user_meta_data->>'full_name'), (au.raw_user_meta_data->>'name'), split_part(au.email, '@', 1), 'مستخدم'),
    au.email,
    COALESCE(au.phone, (au.raw_user_meta_data->>'phone'), ''),
    COALESCE((au.raw_user_meta_data->>'governorate'), 'قنا'),
    COALESCE((au.raw_user_meta_data->>'center'), (au.raw_user_meta_data->>'delivery_center'), ''),
    COALESCE((au.raw_user_meta_data->>'village'), ''),
    COALESCE((au.raw_user_meta_data->>'address'), ''),
    COALESCE((au.raw_user_meta_data->>'address_notes'), ''),
    COALESCE((au.raw_user_meta_data->>'store_name'), (au.raw_user_meta_data->>'username'), ''),
    COALESCE((au.raw_user_meta_data->>'account_type'), 'client'),
    COALESCE((au.raw_user_meta_data->>'status'), 'approved'),
    COALESCE(au.created_at, now()),
    au.last_sign_in_at
FROM auth.users au
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_data ud WHERE ud.id = au.id
);

-- ============================================================
-- 3) Trigger تلقائي لمزامنة أي مستخدم جديد مع كل التفاصيل
-- ============================================================
CREATE OR REPLACE FUNCTION public.misar_sync_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.user_data (
        id, name, email, phone, governorate, center, village, address, address_notes, store_name, account_type, status, created_at, last_login
    )
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1), 'مستخدم'),
        NEW.email,
        COALESCE(NEW.phone, NEW.raw_user_meta_data->>'phone', ''),
        COALESCE(NEW.raw_user_meta_data->>'governorate', 'قنا'),
        COALESCE(NEW.raw_user_meta_data->>'center', NEW.raw_user_meta_data->>'delivery_center', ''),
        COALESCE(NEW.raw_user_meta_data->>'village', ''),
        COALESCE(NEW.raw_user_meta_data->>'address', ''),
        COALESCE(NEW.raw_user_meta_data->>'address_notes', ''),
        COALESCE(NEW.raw_user_meta_data->>'store_name', NEW.raw_user_meta_data->>'username', ''),
        COALESCE(NEW.raw_user_meta_data->>'account_type', 'client'),
        COALESCE(NEW.raw_user_meta_data->>'status', 'approved'),
        COALESCE(NEW.created_at, now()),
        NEW.last_sign_in_at
    )
    ON CONFLICT (id) DO UPDATE SET
        email         = COALESCE(NULLIF(EXCLUDED.email, ''), public.user_data.email),
        phone         = COALESCE(NULLIF(EXCLUDED.phone, ''), public.user_data.phone),
        governorate   = COALESCE(NULLIF(EXCLUDED.governorate, ''), public.user_data.governorate),
        center        = COALESCE(NULLIF(EXCLUDED.center, ''), public.user_data.center),
        village       = COALESCE(NULLIF(EXCLUDED.village, ''), public.user_data.village),
        address       = COALESCE(NULLIF(EXCLUDED.address, ''), public.user_data.address),
        address_notes = COALESCE(NULLIF(EXCLUDED.address_notes, ''), public.user_data.address_notes),
        store_name    = COALESCE(NULLIF(EXCLUDED.store_name, ''), public.user_data.store_name),
        last_login    = COALESCE(EXCLUDED.last_login, public.user_data.last_login);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_sync ON auth.users;
CREATE TRIGGER on_auth_user_created_sync
    AFTER INSERT OR UPDATE ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.misar_sync_new_auth_user();

-- ============================================================
-- 4) جدول كلمات المرور account_credentials وسياساته
-- ============================================================
CREATE TABLE IF NOT EXISTS public.account_credentials (
    user_id uuid PRIMARY KEY,
    plain_password text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.account_credentials ENABLE ROW LEVEL SECURITY;

-- دالة التحقق من سياسة عرض كلمات المرور للمدراء
CREATE OR REPLACE FUNCTION public.passwords_visible_to_managers()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT (setting_value::text)::boolean
         FROM public.app_settings
         WHERE setting_key = 'show_passwords_to_managers'
         LIMIT 1),
        false
    );
$$;

-- سياسة المؤسس: كل الصلاحيات (قراءة، إضافة، تعديل، حذف)
DROP POLICY IF EXISTS "credentials_founder_all" ON public.account_credentials;
CREATE POLICY "credentials_founder_all"
ON public.account_credentials FOR ALL
TO authenticated
USING (public.misar_is_founder_or_admin())
WITH CHECK (public.misar_is_founder_or_admin());

-- سياسة المدير العام: قراءة فقط إذا فعّل المؤسس السياسة
DROP POLICY IF EXISTS "credentials_gm_read_if_allowed" ON public.account_credentials;
CREATE POLICY "credentials_gm_read_if_allowed"
ON public.account_credentials FOR SELECT
TO authenticated
USING (
    passwords_visible_to_managers()
    AND EXISTS (
        SELECT 1 FROM public.user_data ud
        WHERE ud.id = auth.uid() AND ud.account_type IN ('general_manager', 'founder', 'admin')
    )
);

-- سياسة العضو المسجل: يستطيع إدخال وتحديث كلمة مروره الخاصة فقط
DROP POLICY IF EXISTS "credentials_self_insert" ON public.account_credentials;
CREATE POLICY "credentials_self_insert"
ON public.account_credentials FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "credentials_self_update" ON public.account_credentials;
CREATE POLICY "credentials_self_update"
ON public.account_credentials FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- سياسة التسجيل الجديد (anon): تمكين حفظ كلمة المرور أثناء إنشاء الحساب
DROP POLICY IF EXISTS "credentials_anon_insert" ON public.account_credentials;
CREATE POLICY "credentials_anon_insert"
ON public.account_credentials FOR INSERT
TO anon
WITH CHECK (true);

-- منح الصلاحيات
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_credentials TO authenticated;
GRANT INSERT, UPDATE ON public.account_credentials TO anon;

-- التأكد من وجود قيمة سياسة العرض في app_settings
INSERT INTO public.app_settings (setting_key, setting_value, updated_at)
VALUES ('show_passwords_to_managers', 'true', now())
ON CONFLICT (setting_key) DO UPDATE SET updated_at = now();

-- ============================================================
-- 5) التأكد من سياسات قراءة user_data و orders للمؤسس
-- ============================================================
ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "founder_user_data_access" ON public.user_data;
CREATE POLICY "founder_user_data_access"
ON public.user_data FOR SELECT
TO authenticated
USING (public.misar_is_founder_or_admin());

DROP POLICY IF EXISTS "founder_user_data_write" ON public.user_data;
CREATE POLICY "founder_user_data_write"
ON public.user_data FOR ALL
TO authenticated
USING (public.misar_is_founder_or_admin())
WITH CHECK (public.misar_is_founder_or_admin());

-- التأكد من قراءة الطلبات للمؤسس
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "founder_orders_access" ON public.orders;
CREATE POLICY "founder_orders_access"
ON public.orders FOR SELECT
TO authenticated
USING (public.misar_is_founder_or_admin());

COMMIT;

NOTIFY pgrst, 'reload schema';

SELECT 'نجاح! تم إصلاح وتحديث الهاتف، البريد، المركز، المحافظة، العنوان، كلمات المرور، وعدد الطلبات بنجاح.' AS status;
