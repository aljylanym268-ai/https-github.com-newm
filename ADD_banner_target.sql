-- ============================================================
-- نظام الإعلانات الداخلية: وجهة الإعلان بدون رابط خارجي
-- target_type: 'link' (خارجي) | 'product' (منتج داخل التطبيق) | 'screen' (شاشة داخلية)
-- target_value: معرف المنتج (uuid) أو معرف الشاشة مثل marketScreen
-- ============================================================

ALTER TABLE public.banners
    ADD COLUMN IF NOT EXISTS target_type text NOT NULL DEFAULT 'link',
    ADD COLUMN IF NOT EXISTS target_value text;

COMMENT ON COLUMN public.banners.target_type IS 'وجهة الإعلان: link = رابط خارجي, product = منتج, screen = شاشة داخلية';
COMMENT ON COLUMN public.banners.target_value IS 'معرف المنتج أو معرف الشاشة (مثل marketScreen / productDetailScreen)';

-- منح الصلاحيات للقراءة العامة (الزوار يشوفون السلايدر)
GRANT SELECT ON public.banners TO anon, authenticated;
