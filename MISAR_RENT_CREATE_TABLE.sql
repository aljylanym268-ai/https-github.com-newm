-- ============================================================
-- MISAR RENT — إنشاء جداول الإيجارات + سياسات RLS
-- ------------------------------------------------------------
-- يُنفَّذ مرة واحدة في Supabase SQL Editor.
-- لا يعدّل أي جدول أو سياسة موجودة — إنشاء فقط.
-- آمن لإعادة التنفيذ (IF NOT EXISTS / DROP POLICY IF EXISTS).
--
-- يعتمد على الدوال الموجودة فعلاً في المشروع:
--   public.misar_is_founder()      → المؤسس (user_data.account_type = 'founder')
--   public.misar_gm_can(section, action) → المدير العام المرخّص
-- لا يمنح أي صلاحيات جديدة لأي دور.
-- ============================================================

-- دالة سكر: هل المستخدم الحالي إدارة MISAR RENT؟
-- المؤسس دائمًا، أو مدير عام بترخيص misar_rent:view / misar_rent:edit
CREATE OR REPLACE FUNCTION public.misar_rent_is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT public.misar_is_founder()
        OR public.misar_gm_can('misar_rent', 'view')
        OR public.misar_gm_can('misar_rent', 'edit');
$$;

-- دالة سكر: هل المستخدم الحالي يملك صلاحية تعديل إدارة MISAR RENT؟
CREATE OR REPLACE FUNCTION public.misar_rent_can_edit()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT public.misar_is_founder()
        OR public.misar_gm_can('misar_rent', 'edit');
$$;

-- ------------------------------------------------------------
-- 1) العقارات للإيجار
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_properties (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id            uuid REFERENCES auth.users(id) ON DELETE SET NULL,   -- معرف المعلن المسجل
    advertiser_name     text NOT NULL,                 -- اسم المعلن
    advertiser_type     text NOT NULL DEFAULT 'owner'
                        CHECK (advertiser_type IN ('owner','broker','office')),
    advertiser_phone    text NOT NULL,                 -- لا يُعرض للعامة إلا بموافقة المعلن (انظر السطر التالي)
    advertiser_whatsapp text,
    contact_pref        text NOT NULL DEFAULT 'app'
                        CHECK (contact_pref IN ('app','phone','whatsapp')),
    show_phone_consent  boolean NOT NULL DEFAULT false, -- موافقة نشر رقم الهاتف

    title               text NOT NULL,
    property_type       text NOT NULL CHECK (property_type IN
                        ('student','newlywed','family','furnished','daily','shop','office','warehouse','clinic')),
    governorate         text NOT NULL,
    center              text,
    area                text,                          -- المنطقة بالتفصيل
    size_m2             numeric(10,2),
    rooms               integer CHECK (rooms IS NULL OR rooms >= 0),
    bathrooms           integer CHECK (bathrooms IS NULL OR bathrooms >= 0),
    furnished           text NOT NULL DEFAULT 'unfurnished'
                        CHECK (furnished IN ('furnished','semi','unfurnished')),
    price               numeric(12,2) NOT NULL CHECK (price >= 0),
    rent_type           text NOT NULL DEFAULT 'monthly'
                        CHECK (rent_type IN ('daily','monthly','yearly')),
    rent_duration       text,                          -- مدة الإيجار (نص حر: شهر / 6 أشهر / سنة ...)
    description         text,
    amenities           text[] DEFAULT '{}'::text[],
    available_from      date,
    images              text[] NOT NULL DEFAULT '{}'::text[],  -- الصور القديمة (للاستخدام البسيط)
    main_image_index    integer NOT NULL DEFAULT 0,

    -- دورة الحياة
    status              text NOT NULL DEFAULT 'pending_review'
                        CHECK (status IN ('pending_review','published','paused','rented','reserved','rejected','hidden')),
    featured            boolean NOT NULL DEFAULT false,
    rejection_reason    text,
    admin_notes         text,
    reviewed_by         uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at         timestamptz,
    last_renewed_at     timestamptz,
    views_count         integer NOT NULL DEFAULT 0,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS misar_rent_properties_status_idx ON public.misar_rent_properties (status);
CREATE INDEX IF NOT EXISTS misar_rent_properties_gov_idx ON public.misar_rent_properties (governorate, center);
CREATE INDEX IF NOT EXISTS misar_rent_properties_owner_idx ON public.misar_rent_properties (owner_id);
CREATE INDEX IF NOT EXISTS misar_rent_properties_type_idx ON public.misar_rent_properties (property_type);

ALTER TABLE public.misar_rent_properties ENABLE ROW LEVEL SECURITY;

-- قراءة عامة للإعلانات المنشورة فقط
DROP POLICY IF EXISTS mr_properties_public_read ON public.misar_rent_properties;
CREATE POLICY mr_properties_public_read ON public.misar_rent_properties
    FOR SELECT TO anon, authenticated
    USING (status IN ('published','paused','rented','reserved'));

-- المعلن يرى إعلاناته بكل الحالات
DROP POLICY IF EXISTS mr_properties_owner_read ON public.misar_rent_properties;
CREATE POLICY mr_properties_owner_read ON public.misar_rent_properties
    FOR SELECT TO authenticated
    USING (owner_id = auth.uid() OR public.misar_rent_is_admin());

-- إضافة: المعلن المسجل فقط ، والحالة الابتدائية قيد المراجعة
DROP POLICY IF EXISTS mr_properties_owner_insert ON public.misar_rent_properties;
CREATE POLICY mr_properties_owner_insert ON public.misar_rent_properties
    FOR INSERT TO authenticated
    WITH CHECK (owner_id = auth.uid() AND status = 'pending_review');

-- تعديل: المعلن على إعلانه الخاص فقط (RLS يمنع تعديل إعلانات الآخرين).
-- ملاحظة: لا نحصر الحالة هنا لأن إعلانًا منشورًا يمكن تعديله؛
-- حماية الواجهة هي التي تمنع المعلن من نشر إعلان بنفسه.
DROP POLICY IF EXISTS mr_properties_owner_update ON public.misar_rent_properties;
CREATE POLICY mr_properties_owner_update ON public.misar_rent_properties
    FOR UPDATE TO authenticated
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

-- الإدارة: كل الصلاحيات
DROP POLICY IF EXISTS mr_properties_admin_all ON public.misar_rent_properties;
CREATE POLICY mr_properties_admin_all ON public.misar_rent_properties
    FOR ALL TO authenticated
    USING (public.misar_rent_is_admin())
    WITH CHECK (public.misar_rent_is_admin());

-- ------------------------------------------------------------
-- 2) صور العقارات (جدول منفصل فوق images)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_property_images (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id uuid NOT NULL REFERENCES public.misar_rent_properties(id) ON DELETE CASCADE,
    url         text NOT NULL,
    sort_order  integer NOT NULL DEFAULT 0,
    is_main     boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS misar_rent_property_images_pid_idx ON public.misar_rent_property_images (property_id);

ALTER TABLE public.misar_rent_property_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mr_property_images_public_read ON public.misar_rent_property_images;
CREATE POLICY mr_property_images_public_read ON public.misar_rent_property_images
    FOR SELECT TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.misar_rent_properties p
            WHERE p.id = property_id
              AND p.status IN ('published','paused','rented','reserved')
        )
    );

DROP POLICY IF EXISTS mr_property_images_owner_all ON public.misar_rent_property_images;
CREATE POLICY mr_property_images_owner_all ON public.misar_rent_property_images
    FOR ALL TO authenticated
    USING (
        EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.owner_id = auth.uid())
        OR public.misar_rent_is_admin()
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.owner_id = auth.uid())
        OR public.misar_rent_is_admin()
    );

-- ------------------------------------------------------------
-- 3) طلبات السكن (اطلب سكن)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_housing_requests (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    requester_name      text NOT NULL,
    requester_phone     text NOT NULL,
    requester_whatsapp  text,
    show_contact_public boolean NOT NULL DEFAULT false,
    governorate         text NOT NULL,
    center              text,
    area                text,
    housing_type        text NOT NULL CHECK (housing_type IN
                        ('student','newlywed','family','furnished','daily','shop','office','warehouse','clinic')),
    budget              numeric(12,2),
    rooms               integer CHECK (rooms IS NULL OR rooms >= 0),
    furnished           text NOT NULL DEFAULT 'any'
                        CHECK (furnished IN ('furnished','semi','unfurnished','any')),
    needed_at           date,
    rent_duration       text,
    details             text,
    status              text NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open','closed','fulfilled','reviewing','rejected')),
    admin_notes         text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS misar_rent_housing_requests_status_idx ON public.misar_rent_housing_requests (status);
CREATE INDEX IF NOT EXISTS misar_rent_housing_requests_gov_idx ON public.misar_rent_housing_requests (governorate, center);

ALTER TABLE public.misar_rent_housing_requests ENABLE ROW LEVEL SECURITY;

-- قراءة: صاحب الطلب فقط + الإدارة (لا تُنشر أرقام التواصل للعامة)
DROP POLICY IF EXISTS mr_housing_requests_owner_read ON public.misar_rent_housing_requests;
CREATE POLICY mr_housing_requests_owner_read ON public.misar_rent_housing_requests
    FOR SELECT TO authenticated
    USING (user_id = auth.uid() OR public.misar_rent_is_admin());

-- إضافة: المستخدم المسجل
DROP POLICY IF EXISTS mr_housing_requests_insert_own ON public.misar_rent_housing_requests;
CREATE POLICY mr_housing_requests_insert_own ON public.misar_rent_housing_requests
    FOR INSERT TO authenticated
    WITH CHECK (user_id = auth.uid() AND status = 'open');

-- تعديل: صاحب الطلب لحالته/إغلاقه + الإدارة
DROP POLICY IF EXISTS mr_housing_requests_update_own ON public.misar_rent_housing_requests;
CREATE POLICY mr_housing_requests_update_own ON public.misar_rent_housing_requests
    FOR UPDATE TO authenticated
    USING (user_id = auth.uid() OR public.misar_rent_is_admin())
    WITH CHECK (user_id = auth.uid() OR public.misar_rent_is_admin());

-- ------------------------------------------------------------
-- 4) عروض المعلنين على طلبات السكن
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_housing_offers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id   uuid NOT NULL REFERENCES public.misar_rent_housing_requests(id) ON DELETE CASCADE,
    advertiser_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    advertiser_name text NOT NULL,
    advertiser_phone text NOT NULL,
    property_id  uuid REFERENCES public.misar_rent_properties(id) ON DELETE SET NULL,
    message      text,
    offered_price numeric(12,2),
    status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted','rejected','withdrawn')),
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS misar_rent_housing_offers_req_idx ON public.misar_rent_housing_offers (request_id);

ALTER TABLE public.misar_rent_housing_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mr_housing_offers_read ON public.misar_rent_housing_offers;
CREATE POLICY mr_housing_offers_read ON public.misar_rent_housing_offers
    FOR SELECT TO authenticated
    USING (
        advertiser_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_housing_requests r WHERE r.id = request_id AND r.user_id = auth.uid())
        OR public.misar_rent_is_admin()
    );

DROP POLICY IF EXISTS mr_housing_offers_insert ON public.misar_rent_housing_offers;
CREATE POLICY mr_housing_offers_insert ON public.misar_rent_housing_offers
    FOR INSERT TO authenticated
    WITH CHECK (advertiser_id = auth.uid());

DROP POLICY IF EXISTS mr_housing_offers_update ON public.misar_rent_housing_offers;
CREATE POLICY mr_housing_offers_update ON public.misar_rent_housing_offers
    FOR UPDATE TO authenticated
    USING (
        advertiser_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_housing_requests r WHERE r.id = request_id AND r.user_id = auth.uid())
        OR public.misar_rent_is_admin()
    )
    WITH CHECK (
        advertiser_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_housing_requests r WHERE r.id = request_id AND r.user_id = auth.uid())
        OR public.misar_rent_is_admin()
    );

-- ------------------------------------------------------------
-- 5) طلبات المعاينة (6 حالات)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_inspections (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id      uuid NOT NULL REFERENCES public.misar_rent_properties(id) ON DELETE CASCADE,
    requester_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    requester_name   text NOT NULL,
    requester_phone  text NOT NULL,
    proposed_at      timestamptz NOT NULL,
    message          text,
    status           text NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new','reviewing','accepted','rejected','completed','cancelled')),
    advertiser_reply text,
    advertiser_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    responded_at     timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS misar_rent_inspections_prop_idx ON public.misar_rent_inspections (property_id);
CREATE INDEX IF NOT EXISTS misar_rent_inspections_req_idx ON public.misar_rent_inspections (requester_id);

ALTER TABLE public.misar_rent_inspections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mr_inspections_read ON public.misar_rent_inspections;
CREATE POLICY mr_inspections_read ON public.misar_rent_inspections
    FOR SELECT TO authenticated
    USING (
        requester_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.owner_id = auth.uid())
        OR public.misar_rent_is_admin()
    );

DROP POLICY IF EXISTS mr_inspections_insert ON public.misar_rent_inspections;
CREATE POLICY mr_inspections_insert ON public.misar_rent_inspections
    FOR INSERT TO authenticated
    WITH CHECK (
        requester_id = auth.uid()
        AND status = 'new'
        AND EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.status = 'published')
    );

-- تحديث الحالة: طالب المعاينة (إلغاء)، صاحب العقار (قبول/رفض/إكمال)، الإدارة
DROP POLICY IF EXISTS mr_inspections_update ON public.misar_rent_inspections;
CREATE POLICY mr_inspections_update ON public.misar_rent_inspections
    FOR UPDATE TO authenticated
    USING (
        requester_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.owner_id = auth.uid())
        OR public.misar_rent_is_admin()
    )
    WITH CHECK (
        requester_id = auth.uid()
        OR EXISTS (SELECT 1 FROM public.misar_rent_properties p WHERE p.id = property_id AND p.owner_id = auth.uid())
        OR public.misar_rent_is_admin()
    );

-- ------------------------------------------------------------
-- 6) البلاغات
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_reports (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id  uuid REFERENCES public.misar_rent_properties(id) ON DELETE CASCADE,
    reporter_id  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    reason       text NOT NULL,
    details      text,
    status       text NOT NULL DEFAULT 'open'
                 CHECK (status IN ('open','reviewing','resolved','dismissed')),
    admin_reply  text,
    reviewed_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at  timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS misar_rent_reports_prop_idx ON public.misar_rent_reports (property_id);

ALTER TABLE public.misar_rent_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mr_reports_read ON public.misar_rent_reports;
CREATE POLICY mr_reports_read ON public.misar_rent_reports
    FOR SELECT TO authenticated
    USING (reporter_id = auth.uid() OR public.misar_rent_is_admin());

DROP POLICY IF EXISTS mr_reports_insert ON public.misar_rent_reports;
CREATE POLICY mr_reports_insert ON public.misar_rent_reports
    FOR INSERT TO authenticated
    WITH CHECK (reporter_id = auth.uid() AND status = 'open');

DROP POLICY IF EXISTS mr_reports_update_admin ON public.misar_rent_reports;
CREATE POLICY mr_reports_update_admin ON public.misar_rent_reports
    FOR UPDATE TO authenticated
    USING (public.misar_rent_is_admin())
    WITH CHECK (public.misar_rent_is_admin());

-- ------------------------------------------------------------
-- 7) المفضلة
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.misar_rent_favorites (
    user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    property_id uuid NOT NULL REFERENCES public.misar_rent_properties(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, property_id)
);

ALTER TABLE public.misar_rent_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mr_favorites_own ON public.misar_rent_favorites;
CREATE POLICY mr_favorites_own ON public.misar_rent_favorites
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- ------------------------------------------------------------
-- 8) updated_at تلقائي (إعادة استخدام الدالة العامة إن وُجدت)
-- ------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'handle_updated_at' AND pronamespace = 'public'::regnamespace) THEN
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'misar_rent_properties_updated_at') THEN
            CREATE TRIGGER misar_rent_properties_updated_at
                BEFORE UPDATE ON public.misar_rent_properties
                FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'misar_rent_housing_requests_updated_at') THEN
            CREATE TRIGGER misar_rent_housing_requests_updated_at
                BEFORE UPDATE ON public.misar_rent_housing_requests
                FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'misar_rent_inspections_updated_at') THEN
            CREATE TRIGGER misar_rent_inspections_updated_at
                BEFORE UPDATE ON public.misar_rent_inspections
                FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'misar_rent_reports_updated_at') THEN
            CREATE TRIGGER misar_rent_reports_updated_at
                BEFORE UPDATE ON public.misar_rent_reports
                FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
        END IF;
    END IF;
END $$;

-- 9) إعادة تحميل مخطط PostgREST حتى تتعرف الواجهة على الجداول فورًا
NOTIFY pgrst, 'reload schema';
