// ============================================================
// MISAR RENT — قسم العقارات والإيجارات
// مرتبط بقاعدة بيانات Supabase (جداول misar_rent_*)
// ============================================================
'use strict';

const MISAR_RENT_CATEGORIES = [
    { key: 'student',   name: 'سكن الطلاب',               icon: 'fas fa-graduation-cap' },
    { key: 'newlywed',  name: 'شقق المقبلين على الزواج', icon: 'fas fa-ring' },
    { key: 'family',    name: 'السكن العائلي',            icon: 'fas fa-house-user' },
    { key: 'furnished', name: 'الشقق المفروشة',           icon: 'fas fa-couch' },
    { key: 'daily',     name: 'الإيجار اليومي والمؤقت',   icon: 'fas fa-calendar-day' },
    { key: 'shop',      name: 'المحلات التجارية',         icon: 'fas fa-store' },
    { key: 'office',    name: 'المكاتب الإدارية',         icon: 'fas fa-briefcase' },
    { key: 'warehouse', name: 'المخازن',                  icon: 'fas fa-warehouse' },
    { key: 'clinic',    name: 'العيادات والمقرات',        icon: 'fas fa-clinic-medical' }
];
const MISAR_RENT_TYPE_LABELS = Object.fromEntries(MISAR_RENT_CATEGORIES.map(c => [c.key, c.name]));
const MISAR_RENT_ADVERTISER_LABELS = { owner: 'مالك', broker: 'سمسار', office: 'مكتب عقاري' };
const MISAR_RENT_FURNISHED_LABELS = { furnished: 'مفروش', semi: 'نصف مفروش', unfurnished: 'غير مفروش', any: 'غير محدد' };
const MISAR_RENT_RENT_LABELS = { daily: 'يومي', monthly: 'شهري', yearly: 'سنوي' };
const MISAR_RENT_STATUS_LABELS = {
    pending_review: 'قيد المراجعة', published: 'منشور', paused: 'موقوف مؤقتًا',
    rented: 'تم تأجيره', reserved: 'محجوز', rejected: 'مرفوض', hidden: 'مخفي'
};
const MISAR_RENT_INSPECTION_LABELS = {
    new: 'جديد', reviewing: 'قيد المراجعة', accepted: 'تم قبول المعاينة',
    rejected: 'تم رفض الطلب', completed: 'اكتملت المعاينة', cancelled: 'تم الإلغاء'
};
const MISAR_RENT_DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=900&q=80';

// حالة الجلسة المحلية
const mrState = {
    properties: [],
    myFavorites: new Set(),
    activePropertyId: null,
    activeTab: 'browse',      // browse | myListings | inspector | admin
    adminMode: false,
    loaded: false,
    hideAllProps: null,       // null=لم تُقرأ بعد، false=ظاهرة، true=مخفية
    currentGalleryIndex: 0
};

function mrSb() { return window.supabaseClient; }
function mrUser() { return window.appState && window.appState.user; }
function mrUserData() { return window.appState && window.appState.userData; }
function mrIsFounder() {
    const ud = mrUserData();
    return !!(ud && (ud.account_type === 'founder' || ud.account_type === 'admin'));
}
function mrIsAdmin() {
    if (mrIsFounder()) return true;
    if (typeof window.misarGmCan === 'function') {
        try { return window.misarGmCan('misar_rent', 'view') || window.misarGmCan('misar_rent', 'edit'); } catch (e) {}
    }
    return false;
}
function mrEsc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function mrToast(msg, type = 'success') {
    if (typeof showToast === 'function') showToast(msg, type);
    else console.log(msg);
}
function mrMoney(n) { return Number(n || 0).toLocaleString('ar-EG'); }
function mrFmtDate(d) {
    if (!d) return '—';
    try { return new Date(d).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }); }
    catch (e) { return String(d).slice(0, 10); }
}
function mrFmtDateTime(d) {
    if (!d) return '—';
    try { return new Date(d).toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return String(d); }
}
function mrGovCenters() {
    if (typeof MISAR_GOV_CENTERS !== 'undefined' && MISAR_GOV_CENTERS) return MISAR_GOV_CENTERS;
    return {};
}
function mrAllGovernorates() {
    const base = Object.keys(mrGovCenters());
    const extra = [
        'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'الغربية',
        'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس',
        'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان',
        'البحر الأحمر', 'مطروح', 'شمال سيناء', 'جنوب سيناء', 'الوادي الجديد', 'بور فؤاد'
    ];
    return Array.from(new Set(base.concat(extra)));
}

// ============================================================
// تحميل البيانات من Supabase
// ============================================================
async function mrLoadProperties() {
    const sb = mrSb();
    if (!sb) { mrState.properties = []; mrState.loaded = true; return; }
    let query = sb.from('misar_rent_properties')
        .select('*')
        .order('created_at', { ascending: false });
    const { data, error } = await query;
    if (error) {
        console.warn('MISAR RENT load error:', error.message);
        mrState.properties = [];
    } else {
        mrState.properties = data || [];
    }
    mrState.loaded = true;
}

async function mrLoadFavorites() {
    const sb = mrSb(), user = mrUser();
    if (!sb || !user) { mrState.myFavorites = new Set(); return; }
    const { data, error } = await sb.from('misar_rent_favorites').select('property_id').eq('user_id', user.id);
    if (!error && data) mrState.myFavorites = new Set(data.map(r => r.property_id));
}

async function mrRefresh() {
    await Promise.all([mrLoadProperties(), mrLoadFavorites()]);
    await mrIsPropertiesHidden();
    mrRenderAll();
}

// إخفاء العقارات من الواجهة العامة (زر المؤسس في لوحة التحكم → تبويب العقارات)
// يقرأ الحالة من app_settings بمفتاح hide_all_properties (false/غير موجود = ظاهرة، true/"true" = مخفية).
async function mrIsPropertiesHidden(force) {
    try {
        const sb = mrSb();
        if (!sb) return (mrState.hideAllProps === true);
        if (!force && (mrState.hideAllProps === true || mrState.hideAllProps === false)) return mrState.hideAllProps;
        const { data } = await sb.from('app_settings')
            .select('setting_value')
            .eq('setting_key', 'hide_all_properties')
            .maybeSingle();
        const val = data ? data.setting_value : null;
        mrState.hideAllProps = (val === true || val === 'true' || val === '1');
        return mrState.hideAllProps;
    } catch (e) { return false; }
}

window.mrIsPropertiesHidden = mrIsPropertiesHidden;

function mrPublished() {
    if (mrState.hideAllProps === true) return [];
    return mrState.properties.filter(p => p.status === 'published');
}
function mrNewest() {
    if (mrState.hideAllProps === true) return [];
    return mrState.properties.filter(p => p.status === 'published')
        .slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}
function mrFeatured() {
    if (mrState.hideAllProps === true) return [];
    return mrState.properties.filter(p => p.status === 'published' && p.featured);
}

// ============================================================
// التصنيفات
// ============================================================
function renderMisarRentCategories() {
    const grid = document.getElementById('mrCategoryGrid');
    if (!grid) return;
    grid.innerHTML = MISAR_RENT_CATEGORIES.map(category => `
        <button type="button" class="mr-category-card" onclick="chooseMisarRentCategory('${category.key}')">
            <span class="mr-category-icon"><i class="${category.icon}"></i></span>
            <strong>${category.name}</strong>
            <i class="fas fa-arrow-left mr-category-arrow"></i>
        </button>
    `).join('');
}

function chooseMisarRentCategory(key) {
    const sel = document.getElementById('mrTypeFilter');
    if (sel) sel.value = key;
    document.getElementById('mrFilters')?.classList.add('active');
    filterMisarRentProperties();
    document.getElementById('mrPropertiesSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============================================================
// البطاقات
// ============================================================
function mrPropertyImage(p) {
    const imgs = Array.isArray(p.images) ? p.images : [];
    if (imgs.length) return imgs[Math.min(p.main_image_index || 0, imgs.length - 1)] || imgs[0];
    return MISAR_RENT_DEFAULT_IMAGE;
}

function mrStatusBadge(p) {
    if (p.status === 'published') return '';
    const labels = { pending_review: 'قيد المراجعة', paused: 'موقوف', rented: 'تم تأجيره', reserved: 'محجوز', rejected: 'مرفوض', hidden: 'مخفي' };
    return `<span class="mr-status-pill mr-status-${p.status}">${labels[p.status] || p.status}</span>`;
}

function mrPropertyCard(p, opts = {}) {
    const fav = mrState.myFavorites.has(p.id);
    return `
        <article class="mr-property-card" onclick="openMisarRentProperty('${mrEsc(p.id)}')">
            <div class="mr-property-image">
                <img src="${mrEsc(mrPropertyImage(p))}" alt="${mrEsc(p.title)}" loading="lazy">
                ${p.featured ? '<span class="mr-featured"><i class="fas fa-star"></i> مميز</span>' : ''}
                ${mrStatusBadge(p)}
                <button type="button" class="mr-favorite ${fav ? 'active' : ''}" onclick="event.stopPropagation(); toggleMisarRentFavorite('${mrEsc(p.id)}')" aria-label="إضافة للمفضلة"><i class="${fav ? 'fas' : 'far'} fa-heart"></i></button>
            </div>
            <div class="mr-property-body">
                <div class="mr-property-location"><i class="fas fa-location-dot"></i>${mrEsc(p.governorate)}${p.center ? ' — ' + mrEsc(p.center) : ''}${p.area ? ' — ' + mrEsc(p.area) : ''}</div>
                <h3>${mrEsc(p.title)}</h3>
                <div class="mr-property-meta">
                    ${p.size_m2 ? `<span><i class="fas fa-ruler-combined"></i>${p.size_m2} م²</span>` : ''}
                    ${p.rooms != null ? `<span><i class="fas fa-bed"></i>${p.rooms} غرف</span>` : ''}
                    ${p.bathrooms != null ? `<span><i class="fas fa-bath"></i>${p.bathrooms} حمام</span>` : ''}
                </div>
                <div class="mr-property-footer">
                    <strong>${mrMoney(p.price)} ج.م <small>/ ${MISAR_RENT_RENT_LABELS[p.rent_type] || p.rent_type || 'شهري'}</small></strong>
                    <span>${MISAR_RENT_FURNISHED_LABELS[p.furnished] || p.furnished || ''}</span>
                </div>
            </div>
        </article>`;
}

function renderMisarRentProperties(list) {
    const grid = document.getElementById('mrPropertiesGrid');
    if (!grid) return;
    const props = Array.isArray(list) ? list : mrNewest();
    if (!props.length) {
        const hidden = mrState.hideAllProps === true;
        grid.innerHTML = hidden
            ? '<div class="mr-empty"><i class="fas fa-eye-slash"></i><h3>العقارات معطلة مؤقتًا</h3><p>تم إخفاء العقارات من الإدارة حاليًا.</p></div>'
            : '<div class="mr-empty"><i class="fas fa-house-circle-xmark"></i><h3>لا توجد عقارات مطابقة</h3><p>جرّب تغيير المحافظة أو وسّع نطاق السعر.</p></div>';
        return;
    }
    grid.innerHTML = props.map(p => mrPropertyCard(p)).join('');
}

function renderMrFeatured() {
    const section = document.getElementById('mrFeaturedSection');
    const grid = document.getElementById('mrFeaturedGrid');
    if (!section || !grid) return;
    const featured = mrFeatured();
    if (!featured.length) { section.classList.add('mr-hidden'); return; }
    section.classList.remove('mr-hidden');
    grid.innerHTML = featured.map(p => mrPropertyCard(p)).join('');
}

function mrRenderAll() {
    renderMisarRentCategories();
    renderMrFeatured();
    renderMisarRentProperties(mrNewest());
}

// ============================================================
// التصفية والبحث (تعمل على البيانات المحمّلة)
// ============================================================
function filterMisarRentProperties() {
    const q = (document.getElementById('mrSearchQuery')?.value || '').trim().toLowerCase();
    const governorate = document.getElementById('mrGovernorate')?.value || '';
    const center = document.getElementById('mrCenterFilter')?.value || '';
    const area = (document.getElementById('mrAreaFilter')?.value || '').trim().toLowerCase();
    const type = document.getElementById('mrTypeFilter')?.value || '';
    const rentType = document.getElementById('mrRentFilter')?.value || '';
    const rooms = document.getElementById('mrRoomsFilter')?.value || '';
    const furnished = document.getElementById('mrFurnishedFilter')?.value || '';
    const advType = document.getElementById('mrAdvertiserFilter')?.value || '';
    const min = Number(document.getElementById('mrMinPrice')?.value || 0);
    const max = Number(document.getElementById('mrMaxPrice')?.value || 0);
    const minSize = Number(document.getElementById('mrMinSize')?.value || 0);

    const filtered = mrPublished().filter(p => {
        if (governorate && p.governorate !== governorate) return false;
        if (center && p.center !== center) return false;
        if (area && !(`${p.area || ''} ${p.title || ''} ${p.center || ''}`.toLowerCase().includes(area))) return false;
        if (type && p.property_type !== type) return false;
        if (rentType && p.rent_type !== rentType) return false;
        if (rooms && Number(p.rooms || 0) < Number(rooms)) return false;
        if (furnished && p.furnished !== furnished) return false;
        if (advType && p.advertiser_type !== advType) return false;
        if (min && Number(p.price) < min) return false;
        if (max && Number(p.price) > max) return false;
        if (minSize && Number(p.size_m2 || 0) < minSize) return false;
        if (q && !(`${p.title} ${p.governorate} ${p.center || ''} ${p.area || ''} ${p.description || ''}`.toLowerCase().includes(q))) return false;
        return true;
    });
    renderMisarRentProperties(filtered);
    const countEl = document.getElementById('mrResultsCount');
    if (countEl) countEl.textContent = filtered.length ? `عرض ${filtered.length} عقار` : '';
}

function toggleMisarRentFilters() {
    document.getElementById('mrFilters')?.classList.toggle('active');
}
window.toggleMisarRentFilters = toggleMisarRentFilters;

function mrPopulateGovernorateSelects() {
    const govs = mrAllGovernorates();
    ['mrGovernorate', 'mrAddGovernorate', 'mrHousingGov', 'mrGovFilterAdd'].forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const current = sel.value;
        const first = sel.options[0];
        sel.innerHTML = '';
        if (first) sel.appendChild(first.cloneNode(true));
        govs.forEach(g => { const o = document.createElement('option'); o.value = g; o.textContent = g; sel.appendChild(o); });
        if (current) sel.value = current;
    });
}

function mrPopulateCenterSelects(sourceSelId, targetId) {
    const source = document.getElementById(sourceSelId);
    const target = document.getElementById(targetId);
    if (!source || !target) return;
    const gov = source.value;
    const centers = (mrGovCenters()[gov] || []);
    const prev = target.value;
    target.innerHTML = '<option value="">اختر المركز / المدينة</option>';
    centers.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; target.appendChild(o); });
    if (prev && centers.includes(prev)) target.value = prev;
}

// ============================================================
// المفضلة
// ============================================================
async function toggleMisarRentFavorite(propertyId) {
    const sb = mrSb(), user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا لإضافة العقارات للمفضلة', 'warning'); return; }
    if (!sb) return;
    const exists = mrState.myFavorites.has(propertyId);
    try {
        if (exists) {
            const { error } = await sb.from('misar_rent_favorites').delete().eq('user_id', user.id).eq('property_id', propertyId);
            if (error) throw error;
            mrState.myFavorites.delete(propertyId);
        } else {
            const { error } = await sb.from('misar_rent_favorites').insert({ user_id: user.id, property_id: propertyId });
            if (error) throw error;
            mrState.myFavorites.add(propertyId);
        }
        mrRenderAll();
        mrToast(exists ? 'تمت إزالة العقار من المفضلة' : 'تمت الإضافة للمفضلة', 'success');
    } catch (err) {
        mrToast('تعذر تحديث المفضلة: ' + (err.message || err), 'error');
    }
}

function showMisarRentFavorites() {
    const favorites = mrPublished().filter(p => mrState.myFavorites.has(p.id));
    renderMisarRentProperties(favorites);
    const countEl = document.getElementById('mrResultsCount');
    if (countEl) countEl.textContent = favorites.length ? `المفضلة: ${favorites.length} عقار` : 'لا توجد عقارات في المفضلة';
    document.getElementById('mrPropertiesSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============================================================
// صفحة تفاصيل العقار
// ============================================================
function mrFindProperty(id) { return mrState.properties.find(p => String(p.id) === String(id)); }

function openMisarRentProperty(propertyId) {
    const p = mrFindProperty(propertyId);
    if (!p) return;
    mrState.activePropertyId = propertyId;
    mrState.currentGalleryIndex = 0;
    const detail = document.getElementById('mrPropertyDetail');
    if (!detail) return;
    const imgs = (Array.isArray(p.images) && p.images.length) ? p.images : [MISAR_RENT_DEFAULT_IMAGE];
    // الفتح يتطلب توافق: الإعلان غير منشور لا يظهر إلا لصاحبه أو الإدارة
    const isOwner = mrUser() && p.owner_id === mrUser().id;
    if (p.status !== 'published' && !isOwner && !mrIsAdmin()) { mrToast('هذا الإعلان غير متاح حاليًا', 'warning'); return; }

    const showPhone = p.show_phone_consent && p.advertiser_phone;
    const waNumber = String(p.advertiser_whatsapp || p.advertiser_phone || '').replace(/[^0-9]/g, '');
    const autoWaText = encodeURIComponent(`مرحبًا، أنا مهتم بعقار "${p.title}" على MISAR RENT (${p.governorate}${p.center ? ' - ' + p.center : ''}).`);
    const waHref = waNumber ? `https://wa.me/${waNumber}${waNumber.startsWith('0') ? '' : ''}?text=${autoWaText}` : '#';
    const fav = mrState.myFavorites.has(p.id);
    const publishedDate = p.created_at ? mrFmtDate(p.created_at) : '';
    const updatedDate = p.updated_at ? mrFmtDate(p.updated_at) : '';

    detail.innerHTML = `
        <button type="button" class="mr-detail-close" onclick="closeMisarRentProperty()" aria-label="إغلاق"><i class="fas fa-times"></i></button>
        <div class="mr-detail-gallery" id="mrDetailGallery">
            <img id="mrGalleryMain" src="${mrEsc(imgs[0])}" alt="${mrEsc(p.title)}">
            ${imgs.length > 1 ? `
                <button type="button" class="mr-gallery-nav prev" onclick="event.stopPropagation(); mrGallerySlide(-1)" aria-label="السابق"><i class="fas fa-chevron-right"></i></button>
                <button type="button" class="mr-gallery-nav next" onclick="event.stopPropagation(); mrGallerySlide(1)" aria-label="التالي"><i class="fas fa-chevron-left"></i></button>
            ` : ''}
            <span class="mr-gallery-count">${imgs.length > 1 ? '<span id="mrGalleryCount">1</span> / ' + imgs.length : ''}</span>
        </div>
        ${imgs.length > 1 ? `<div class="mr-gallery-thumbs">${imgs.map((u, i) => `<img src="${mrEsc(u)}" alt="صورة ${i + 1}" class="${i === 0 ? 'active' : ''}" onclick="mrGalleryGo(${i})">`).join('')}</div>` : ''}
        <div class="mr-detail-content">
            <div class="mr-detail-location"><i class="fas fa-location-dot"></i>${mrEsc(p.governorate)}${p.center ? ' — ' + mrEsc(p.center) : ''}${p.area ? ' — ' + mrEsc(p.area) : ''}</div>
            <h2>${mrEsc(p.title)}</h2>
            <div class="mr-detail-tags">
                <span class="mr-detail-tag type">${mrEsc(MISAR_RENT_TYPE_LABELS[p.property_type] || p.property_type)}</span>
                <span class="mr-detail-tag adv">${mrEsc(MISAR_RENT_ADVERTISER_LABELS[p.advertiser_type] || p.advertiser_type)}</span>
                ${p.status !== 'published' ? `<span class="mr-detail-tag status">${MISAR_RENT_STATUS_LABELS[p.status] || p.status}</span>` : ''}
            </div>
            <div class="mr-detail-price">${mrMoney(p.price)} ج.م <small>/ ${mrEsc(MISAR_RENT_RENT_LABELS[p.rent_type] || p.rent_type || 'شهري')}</small></div>
            <div class="mr-detail-specs">
                ${p.size_m2 ? `<span><i class="fas fa-ruler-combined"></i><strong>${p.size_m2} م²</strong><small>مساحة</small></span>` : ''}
                ${p.rooms != null ? `<span><i class="fas fa-bed"></i><strong>${p.rooms}</strong><small>غرف</small></span>` : ''}
                ${p.bathrooms != null ? `<span><i class="fas fa-bath"></i><strong>${p.bathrooms}</strong><small>حمامات</small></span>` : ''}
                <span><i class="fas fa-couch"></i><strong>${mrEsc(MISAR_RENT_FURNISHED_LABELS[p.furnished] || p.furnished || '—')}</strong><small>التأثيث</small></span>
            </div>
            <div class="mr-detail-facts">
                <div><i class="fas fa-clock"></i> <strong>مدة الإيجار:</strong> ${mrEsc(p.rent_duration || 'حسب الاتفاق')}</div>
                <div><i class="fas fa-calendar-alt"></i> <strong>متاح من:</strong> ${p.available_from ? mrFmtDate(p.available_from) : 'متاح الآن'}</div>
                <div><i class="fas fa-calendar-plus"></i> <strong>تاريخ النشر:</strong> ${mrEsc(publishedDate)}${updatedDate && updatedDate !== publishedDate ? ` · <span>آخر تحديث: ${mrEsc(updatedDate)}</span>` : ''}</div>
            </div>
            ${p.description ? `<p class="mr-detail-description">${mrEsc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
            ${(Array.isArray(p.amenities) && p.amenities.length) ? `<div class="mr-detail-amenities"><strong>المميزات والخدمات:</strong><div>${p.amenities.map(a => `<span><i class="fas fa-check"></i> ${mrEsc(a)}</span>`).join('')}</div></div>` : ''}

            <div class="mr-owner-card">
                <div class="mr-owner-avatar"><i class="fas fa-user"></i></div>
                <div><strong>${mrEsc(p.advertiser_name || 'معلن')}</strong><span>صفة المعلن: ${mrEsc(MISAR_RENT_ADVERTISER_LABELS[p.advertiser_type] || p.advertiser_type)}</span></div>
                <span class="mr-owner-status"><i class="fas fa-circle-check"></i> ${p.show_phone_consent ? 'نشر الرقم بموافقة المعلن' : 'التواصل عبر المنصة'}</span>
            </div>
            <div class="mr-detail-disclaimer"><i class="fas fa-info-circle"></i> الإعلان يُراجع من إدارة MISAR RENT قبل النشر، والموافقة عليه لا تُعد توثيقًا قانونيًا للعقار. يُرجى المعاينة والتأكد من الورقيات قبل الدفع.</div>
            <div class="mr-detail-actions">
                <button type="button" class="mr-call" onclick="mrCallAdvertiser('${mrEsc(p.id)}')"><i class="fas fa-phone"></i> اتصال بالمعلن</button>
                <button type="button" class="mr-whatsapp" ${waNumber ? `onclick="window.open('${mrEsc(waHref)}', '_blank')"` : `onclick="mrToast('لم يُضف المعلن رقم واتساب','info')"`}><i class="fab fa-whatsapp"></i> واتساب</button>
                <button type="button" class="mr-preview" onclick="openMisarRentInspection('${mrEsc(p.id)}')"><i class="fas fa-calendar-check"></i> طلب معاينة</button>
                <button type="button" class="mr-fav-detail ${fav ? 'active' : ''}" onclick="toggleMisarRentFavorite('${mrEsc(p.id)}')"><i class="${fav ? 'fas' : 'far'} fa-heart"></i> ${fav ? 'في المفضلة' : 'أضف للمفضلة'}</button>
                <button type="button" class="mr-report-btn" onclick="openMisarRentReport('${mrEsc(p.id)}')"><i class="fas fa-flag"></i> إبلاغ</button>
            </div>
        </div>
    `;
    // لحماية الأرقام: نعرض الرقم فقط إذا كانت لديه موافقة نشر
    if (showPhone) {
        const callBtn = detail.querySelector('.mr-call');
        if (callBtn) callBtn.setAttribute('onclick', `window.location.href='tel:${mrEsc(p.advertiser_phone)}'`);
    }
    document.getElementById('mrPropertyModal').classList.add('active');
}

function closeMisarRentProperty() { document.getElementById('mrPropertyModal')?.classList.remove('active'); }

function mrGalleryGo(index) {
    const p = mrFindProperty(mrState.activePropertyId);
    if (!p) return;
    const imgs = (Array.isArray(p.images) && p.images.length) ? p.images : [MISAR_RENT_DEFAULT_IMAGE];
    mrState.currentGalleryIndex = (index + imgs.length) % imgs.length;
    const main = document.getElementById('mrGalleryMain');
    if (main) main.src = imgs[mrState.currentGalleryIndex];
    document.getElementById('mrGalleryCount') && (document.getElementById('mrGalleryCount').textContent = mrState.currentGalleryIndex + 1);
    document.querySelectorAll('.mr-gallery-thumbs img').forEach((t, i) => t.classList.toggle('active', i === mrState.currentGalleryIndex));
}
function mrGallerySlide(delta) { mrGalleryGo(mrState.currentGalleryIndex + delta); }

function mrCallAdvertiser(id) {
    const p = mrFindProperty(id);
    if (!p) return;
    if (!p.show_phone_consent || !p.advertiser_phone) {
        mrToast('المعلن لم يسمح بنشر رقم الهاتف — استخدم طلب المعاينة أو واتساب', 'info');
        return;
    }
    window.location.href = `tel:${p.advertiser_phone}`;
}

// ============================================================
// طلب المعاينة
// ============================================================
function openMisarRentInspection(propertyId) {
    mrState.inspectTarget = propertyId;
    const modal = document.getElementById('mrInspectionModal');
    if (!modal) return;
    const user = mrUser();
    const nameEl = document.getElementById('mriName');
    const phoneEl = document.getElementById('mriPhone');
    if (user && nameEl && !nameEl.value) nameEl.value = (mrUserData() && mrUserData().name) || '';
    if (user && phoneEl && !phoneEl.value) phoneEl.value = (mrUserData() && mrUserData().phone) || '';
    const dateEl = document.getElementById('mriDate');
    if (dateEl) dateEl.min = new Date().toISOString().slice(0, 16);
    modal.classList.add('active');
}
function closeMisarRentInspection() { document.getElementById('mrInspectionModal')?.classList.remove('active'); }

async function submitMisarRentInspection(event) {
    event.preventDefault();
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا لطلب المعاينة', 'warning'); return; }
    const sb = mrSb();
    const propertyId = mrState.inspectTarget;
    const p = mrFindProperty(propertyId);
    if (!p || p.status !== 'published') { mrToast('العقار غير متاح للمعاينة', 'error'); return; }
    const name = (document.getElementById('mriName')?.value || '').trim();
    const phone = (document.getElementById('mriPhone')?.value || '').trim();
    const dateVal = document.getElementById('mriDate')?.value;
    const msg = (document.getElementById('mriMessage')?.value || '').trim();
    if (!name || !phone || !dateVal) { mrToast('أكمل الاسم والهاتف وموعد المعاينة', 'warning'); return; }
    try {
        const { error } = await sb.from('misar_rent_inspections').insert({
            property_id: propertyId,
            requester_id: user.id,
            requester_name: name,
            requester_phone: phone,
            proposed_at: new Date(dateVal).toISOString(),
            message: msg || null,
            status: 'new',
            advertiser_id: p.owner_id
        });
        if (error) throw error;
        mrToast('تم إرسال طلب المعاينة — ستتابع الرد من «طلباتي»', 'success');
        closeMisarRentInspection();
        document.getElementById('mrInspectionForm')?.reset();
    } catch (err) {
        mrToast('فشل إرسال طلب المعاينة: ' + (err.message || err), 'error');
    }
}

// ============================================================
// الإبلاغ عن إعلان
// ============================================================
function openMisarRentReport(propertyId) {
    mrState.reportTarget = propertyId;
    document.getElementById('mrReportModal')?.classList.add('active');
}
function closeMisarRentReport() { document.getElementById('mrReportModal')?.classList.remove('active'); }

async function submitMisarRentReport(event) {
    event.preventDefault();
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا للإبلاغ عن إعلان', 'warning'); return; }
    const sb = mrSb();
    const reason = (document.getElementById('mrrReason')?.value || '').trim();
    const details = (document.getElementById('mrrDetails')?.value || '').trim();
    if (!reason) { mrToast('اختر سبب الإبلاغ', 'warning'); return; }
    try {
        const { error } = await sb.from('misar_rent_reports').insert({
            property_id: mrState.reportTarget,
            reporter_id: user.id,
            reason,
            details: details || null,
            status: 'open'
        });
        if (error) throw error;
        mrToast('تم إرسال البلاغ للإدارة — شكرًا لمساهمتك', 'success');
        closeMisarRentReport();
        document.getElementById('mrReportForm')?.reset();
    } catch (err) {
        mrToast('فشل إرسال البلاغ: ' + (err.message || err), 'error');
    }
}

// ============================================================
// نظام إضافة العقار (مع رفع الصور)
// ============================================================
const mrUpload = { files: [], previews: [] };  // {file, dataUrl}
let mrEditingId = null;

function openMisarRentAddProperty(editId = null) {
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا لإضافة عقار', 'warning'); showScreen?.('loginScreen'); return; }
    mrEditingId = editId;
    mrUpload.files = []; mrUpload.previews = [];
    const modal = document.getElementById('mrAddPropertyModal');
    const form = document.getElementById('mrAddPropertyForm');
    if (!modal || !form) return;
    form.reset();
    const heading = modal.querySelector('.mr-form-heading h3');
    const submitBtn = form.querySelector('.mr-form-submit');
    const note = form.querySelector('.mr-form-note');

    mrPopulateGovernorateSelects();
    if (editId) {
        const p = mrFindProperty(editId);
        if (!p || p.owner_id !== user.id) { mrToast('لا يمكنك تعديل هذا الإعلان', 'error'); return; }
        if (heading) heading.innerHTML = '<i class="fas fa-pen-to-square"></i> تعديل الإعلان';
        if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-save"></i> حفظ التعديلات';
        if (note) note.innerHTML = '<i class="fas fa-info-circle"></i> بعد التعديل يُعاد الإعلان إلى قائمة المراجعة للموافقة عليه.';
        form.elements.title.value = p.title || '';
        form.elements.property_type.value = p.property_type || '';
        form.elements.governorate.value = p.governorate || '';
        mrPopulateCenterSelects('mrAddGovernorate', 'mrAddCenter');
        form.elements.center.value = p.center || '';
        form.elements.area.value = p.area || '';
        form.elements.size_m2.value = p.size_m2 || '';
        form.elements.rooms.value = p.rooms != null ? p.rooms : '';
        form.elements.bathrooms.value = p.bathrooms != null ? p.bathrooms : '';
        form.elements.furnished.value = p.furnished || 'unfurnished';
        form.elements.price.value = p.price || '';
        form.elements.rent_type.value = p.rent_type || 'monthly';
        form.elements.rent_duration.value = p.rent_duration || '';
        form.elements.available_from.value = p.available_from || '';
        form.elements.description.value = p.description || '';
        form.elements.advertiser_name.value = p.advertiser_name || '';
        form.elements.advertiser_type.value = p.advertiser_type || 'owner';
        form.elements.advertiser_phone.value = p.advertiser_phone || '';
        form.elements.advertiser_whatsapp.value = p.advertiser_whatsapp || '';
        form.elements.show_phone_consent.checked = !!p.show_phone_consent;
        form.elements.amenities.value = (p.amenities || []).join('، ');
        mrUpload.previewUrls = Array.isArray(p.images) ? [...p.images] : [];
        mrRenderUploadPreview();
    } else {
        if (heading) heading.innerHTML = '<i class="fas fa-house-circle-check"></i> اعرض عقارك للإيجار';
        if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> إرسال للمراجعة';
        if (note) note.innerHTML = '<i class="fas fa-shield-alt"></i> يُراجع الإعلان من إدارة MISAR RENT قبل النشر. الصور يجب أن تكون للعقار نفسه.';
        mrUpload.previewUrls = [];
        mrRenderUploadPreview();
        if (mrUserData()) {
            if (!form.elements.advertiser_name.value) form.elements.advertiser_name.value = mrUserData().name || '';
            if (!form.elements.advertiser_phone.value) form.elements.advertiser_phone.value = mrUserData().phone || '';
        }
    }
    modal.classList.add('active');
}
function closeMisarRentAddProperty() { document.getElementById('mrAddPropertyModal')?.classList.remove('active'); mrEditingId = null; }

function mrHandleImageSelect(event) {
    const files = Array.from(event.target.files || []).slice(0, 8);
    files.forEach(file => {
        if (!file.type.startsWith('image/')) return;
        if (file.size > 10 * 1024 * 1024) { mrToast(`الملف ${file.name} كبير جدًا (الحد 10MB)`, 'warning'); return; }
        const reader = new FileReader();
        reader.onload = e => {
            mrUpload.files.push({ file, dataUrl: e.target.result });
            mrRenderUploadPreview();
        };
        reader.readAsDataURL(file);
    });
    event.target.value = '';
}

function mrRenderUploadPreview() {
    const preview = document.getElementById('mrImagePreview');
    if (!preview) return;
    const html = [];
    (mrUpload.previewUrls || []).forEach((url, i) => {
        html.push(`<div class="mr-upload-item ${i === 0 ? 'main' : ''}">
            <img src="${mrEsc(url)}" alt="صورة العقار">
            ${i === 0 ? '<span class="mr-main-badge">رئيسية</span>' : ''}
            <button type="button" class="mr-upload-remove" onclick="mrRemoveExistingImage(${i})" aria-label="حذف"><i class="fas fa-times"></i></button>
        </div>`);
    });
    mrUpload.files.forEach((f, i) => {
        html.push(`<div class="mr-upload-item">
            <img src="${f.dataUrl}" alt="معاينة صورة العقار">
            <button type="button" class="mr-upload-remove" onclick="mrRemoveLocalImage(${i})" aria-label="حذف"><i class="fas fa-times"></i></button>
        </div>`);
    });
    preview.innerHTML = html.join('') || '<span class="mr-upload-empty">لم تُضف صور بعد</span>';
}
function mrRemoveExistingImage(i) { mrUpload.previewUrls.splice(i, 1); mrRenderUploadPreview(); }
function mrRemoveLocalImage(i) { mrUpload.files.splice(i, 1); mrRenderUploadPreview(); }

async function mrUploadImage(file) {
    const sb = mrSb();
    const user = mrUser();
    if (!sb || !user) throw new Error('يلزم تسجيل الدخول');
    let blob = file;
    if (typeof compressImage === 'function') {
        try { blob = await compressImage(file, 1000, 1000, 0.8); } catch (e) { blob = file; }
    }
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `misar-rent/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from('property-images').upload(path, blob);
    if (error) throw error;
    const { data } = sb.storage.from('property-images').getPublicUrl(path);
    return data.publicUrl;
}

async function submitMisarRentAddProperty(event) {
    event.preventDefault();
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا', 'warning'); return; }
    const sb = mrSb();
    const form = event.target;
    const f = form.elements;
    const title = (f.title.value || '').trim();
    const governorate = f.governorate.value || '';
    const price = Number(f.price.value || 0);
    if (!title || !governorate || !f.property_type.value || !price) {
        mrToast('أكمل العنوان والنوع والمحافظة والسعر', 'warning'); return;
    }
    const submitBtn = form.querySelector('.mr-form-submit');
    const oldHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الحفظ...'; }
    try {
        // رفع الصور الجديدة
        const uploadedUrls = [];
        for (const item of mrUpload.files) {
            const url = await mrUploadImage(item.file);
            uploadedUrls.push(url);
        }
        const allUrls = [...(mrUpload.previewUrls || []), ...uploadedUrls];
        if (!allUrls.length) throw new Error('أضف صورة واحدة على الأقل للعقار');
        const amenities = (f.amenities.value || '').split(/[،,\n]/).map(s => s.trim()).filter(Boolean).slice(0, 20);
        const payload = {
            advertiser_name: (f.advertiser_name.value || '').trim() || 'معلن',
            advertiser_type: f.advertiser_type.value || 'owner',
            advertiser_phone: (f.advertiser_phone.value || '').trim(),
            advertiser_whatsapp: (f.advertiser_whatsapp.value || '').trim() || null,
            show_phone_consent: !!f.show_phone_consent.checked,
            title,
            property_type: f.property_type.value,
            governorate,
            center: f.center.value || null,
            area: (f.area.value || '').trim() || null,
            size_m2: f.size_m2.value ? Number(f.size_m2.value) : null,
            rooms: f.rooms.value !== '' ? Number(f.rooms.value) : null,
            bathrooms: f.bathrooms.value !== '' ? Number(f.bathrooms.value) : null,
            furnished: f.furnished.value || 'unfurnished',
            price,
            rent_type: f.rent_type.value || 'monthly',
            rent_duration: (f.rent_duration.value || '').trim() || null,
            available_from: f.available_from.value || null,
            description: (f.description.value || '').trim() || null,
            amenities,
            images: allUrls,
            main_image_index: 0,
            status: 'pending_review',
            updated_at: new Date().toISOString()
        };
        if (mrEditingId) {
            const { error } = await sb.from('misar_rent_properties').update(payload).eq('id', mrEditingId).eq('owner_id', user.id);
            if (error) throw error;
            mrToast('تم حفظ التعديلات وإعادة الإعلان للمراجعة', 'success');
        } else {
            payload.owner_id = user.id;
            const { error } = await sb.from('misar_rent_properties').insert(payload);
            if (error) throw error;
            mrToast('تم إرسال إعلانك للمراجعة — سيظهر بعد موافقة الإدارة', 'success');
        }
        closeMisarRentAddProperty();
        await mrRefresh();
        if (mrState.activeTab === 'myListings') mrRenderMyListings();
    } catch (err) {
        mrToast('فشل حفظ الإعلان: ' + (err.message || err), 'error');
    } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = oldHtml; }
    }
}

// ============================================================
// نظام «اطلب سكن»
// ============================================================
function openMisarRentHousingRequest() {
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا لإرسال طلب السكن', 'warning'); showScreen?.('loginScreen'); return; }
    mrPopulateGovernorateSelects();
    const form = document.getElementById('mrHousingRequestForm');
    if (form && mrUserData()) {
        if (!form.elements.requester_name?.value) form.elements.requester_name && (form.elements.requester_name.value = mrUserData().name || '');
        if (!form.elements.requester_phone?.value) form.elements.requester_phone && (form.elements.requester_phone.value = mrUserData().phone || '');
    }
    const needed = document.getElementById('mrHousingNeededAt');
    if (needed) needed.min = new Date().toISOString().slice(0, 10);
    document.getElementById('mrHousingRequestModal')?.classList.add('active');
}
function closeMisarRentHousingRequest() { document.getElementById('mrHousingRequestModal')?.classList.remove('active'); }

async function submitMisarRentHousingRequest(event) {
    event.preventDefault();
    const user = mrUser();
    if (!user) { mrToast('سجّل الدخول أولًا', 'warning'); return; }
    const sb = mrSb();
    const f = event.target.elements;
    const name = (f.requester_name?.value || '').trim() || (mrUserData()?.name || '');
    const phone = (f.requester_phone?.value || '').trim() || (mrUserData()?.phone || '');
    const governorate = f.governorate?.value || '';
    const housing_type = f.housing_type?.value || '';
    if (!name || !phone || !governorate || !housing_type) { mrToast('أكمل الاسم والهاتف والمحافظة ونوع السكن', 'warning'); return; }
    try {
        const { error } = await sb.from('misar_rent_housing_requests').insert({
            user_id: user.id,
            requester_name: name,
            requester_phone: phone,
            requester_whatsapp: (f.requester_whatsapp?.value || '').trim() || null,
            show_contact_public: false,
            governorate,
            center: f.center?.value || null,
            area: (f.area?.value || '').trim() || null,
            housing_type,
            budget: f.budget?.value ? Number(f.budget.value) : null,
            rooms: f.rooms?.value ? Number(f.rooms.value) : null,
            furnished: f.furnished?.value || 'any',
            needed_at: f.needed_at?.value || null,
            rent_duration: (f.rent_duration?.value || '').trim() || null,
            details: (f.details?.value || '').trim() || null,
            status: 'open'
        });
        if (error) throw error;
        mrToast('تم إرسال طلب السكن بنجاح — بياناتك محمية ولا تظهر للعامة', 'success');
        closeMisarRentHousingRequest();
        event.target.reset();
    } catch (err) {
        mrToast('فشل إرسال الطلب: ' + (err.message || err), 'error');
    }
}

// ============================================================
// لوحة المعلن (إعلاناتي) + طلبات المعاينة الواردة
// ============================================================
function mrSwitchTab(tab) {
    mrState.activeTab = tab;
    document.querySelectorAll('.mr-tab-panel').forEach(el => el.id === `mrTab-${tab}` ? el.classList.remove('mr-hidden') : el.classList.add('mr-hidden'));
    document.querySelectorAll('.mr-tabs .mr-tab').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    if (tab === 'myListings') mrRenderMyListings();
    if (tab === 'admin') mrRenderAdmin();
    if (tab === 'inbox') mrRenderInbox();
}

function mrMyListings() {
    const user = mrUser();
    if (!user) return [];
    return mrState.properties.filter(p => p.owner_id === user.id);
}

function mrRenderMyListings() {
    const body = document.getElementById('mrMyListingsBody');
    if (!body) return;
    const user = mrUser();
    if (!user) {
        body.innerHTML = '<div class="mr-empty"><i class="fas fa-lock"></i><h3>سجّل الدخول لعرض إعلاناتك</h3><p>تستطيع إضافة العقارات وتعديلها ومتابعة طلبات المعاينة من هنا.</p></div>';
        return;
    }
    const list = mrMyListings();
    if (!list.length) {
        body.innerHTML = '<div class="mr-empty"><i class="fas fa-house-circle-check"></i><h3>لا توجد إعلانات بعد</h3><p>اضغط «اعرض عقارك مجانًا» لإضافة أول إعلان.</p></div>';
        return;
    }
    body.innerHTML = list.map(p => `
        <div class="mr-listing-row">
            <img src="${mrEsc(mrPropertyImage(p))}" alt="${mrEsc(p.title)}">
            <div class="mr-listing-info">
                <strong>${mrEsc(p.title)}</strong>
                <span>${mrEsc(p.governorate)}${p.center ? ' — ' + mrEsc(p.center) : ''} · ${mrMoney(p.price)} ج.م / ${MISAR_RENT_RENT_LABELS[p.rent_type] || p.rent_type}</span>
                <span class="mr-listing-status status-${p.status}">${MISAR_RENT_STATUS_LABELS[p.status] || p.status}</span>
                ${p.status === 'rejected' && p.rejection_reason ? `<span class="mr-reject-reason">سبب الرفض: ${mrEsc(p.rejection_reason)}</span>` : ''}
            </div>
            <div class="mr-listing-actions">
                <button type="button" onclick="openMisarRentAddProperty('${mrEsc(p.id)}')"><i class="fas fa-pen"></i> تعديل</button>
                ${p.status === 'published' ? `<button type="button" onclick="mrSetPropertyStatus('${mrEsc(p.id)}','paused')"><i class="fas fa-pause"></i> إيقاف</button>` : ''}
                ${p.status === 'paused' ? `<button type="button" onclick="mrSetPropertyStatus('${mrEsc(p.id)}','published')"><i class="fas fa-play"></i> استئناف</button>` : ''}
                ${p.status === 'published' ? `<button type="button" onclick="mrSetPropertyStatus('${mrEsc(p.id)}','rented')"><i class="fas fa-handshake"></i> تم التأجير</button>` : ''}
                ${p.status === 'published' ? `<button type="button" onclick="mrSetPropertyStatus('${mrEsc(p.id)}','reserved')"><i class="fas fa-lock"></i> محجوز</button>` : ''}
                <button type="button" onclick="openMisarRentProperty('${mrEsc(p.id)}')"><i class="fas fa-eye"></i> معاينة</button>
                <button type="button" class="danger" onclick="mrDeleteProperty('${mrEsc(p.id)}')"><i class="fas fa-trash"></i> حذف</button>
            </div>
        </div>
    `).join('');
}

async function mrSetPropertyStatus(id, status) {
    const user = mrUser(); const sb = mrSb();
    if (!user || !sb) return;
    const p = mrFindProperty(id);
    if (!p || p.owner_id !== user.id) { mrToast('لا يمكنك تعديل هذا الإعلان', 'error'); return; }
    // المعلن لا يستطيع النشر إلا إذا كان منشورًا سابقًا (استئناف بعد الإيقاف)
    if (status === 'published' && p.status !== 'paused') { mrToast('الإعلان الجديد يحتاج موافقة الإدارة', 'warning'); return; }
    try {
        const { error } = await sb.from('misar_rent_properties').update({ status, updated_at: new Date().toISOString() }).eq('id', id).eq('owner_id', user.id);
        if (error) throw error;
        p.status = status;
        mrToast('تم تحديث حالة الإعلان', 'success');
        mrRenderMyListings(); mrRenderAll();
    } catch (err) { mrToast('فشل التحديث: ' + (err.message || err), 'error'); }
}

async function mrDeleteProperty(id) {
    const user = mrUser(); const sb = mrSb();
    if (!user || !sb) return;
    const p = mrFindProperty(id);
    if (!p || p.owner_id !== user.id) { mrToast('لا يمكنك حذف هذا الإعلان', 'error'); return; }
    if (!confirm('حذف هذا الإعلان نهائيًا؟')) return;
    try {
        const { error } = await sb.from('misar_rent_properties').delete().eq('id', id).eq('owner_id', user.id);
        if (error) throw error;
        mrState.properties = mrState.properties.filter(x => x.id !== id);
        mrToast('تم حذف الإعلان', 'success');
        mrRenderMyListings(); mrRenderAll();
    } catch (err) { mrToast('فشل الحذف: ' + (err.message || err), 'error'); }
}

// صندوق الوارد: طلبات المعاينة (الواردة لصاحب العقار + الصادرة من المستخدم)
async function mrLoadInspections() {
    const sb = mrSb(), user = mrUser();
    if (!sb || !user) return [];
    // RLS يحدد ما نراه: الطلبات التي أرسلتها + طلبات عقاراتي
    const { data, error } = await sb.from('misar_rent_inspections').select('*').order('created_at', { ascending: false });
    if (error) { console.warn(error.message); return []; }
    return data || [];
}

async function mrRenderInbox() {
    const body = document.getElementById('mrInboxBody');
    if (!body) return;
    const user = mrUser();
    if (!user) { body.innerHTML = '<div class="mr-empty"><i class="fas fa-lock"></i><h3>سجّل الدخول لمتابعة طلبات المعاينة</h3></div>'; return; }
    body.innerHTML = '<div class="mr-loading"><i class="fas fa-spinner fa-spin"></i> جاري التحميل...</div>';
    const rows = await mrLoadInspections();
    if (!rows.length) { body.innerHTML = '<div class="mr-empty"><i class="fas fa-calendar-check"></i><h3>لا توجد طلبات معاينة</h3></div>'; return; }
    const props = new Map(mrState.properties.map(p => [p.id, p]));
    body.innerHTML = rows.map(r => {
        const p = props.get(r.property_id);
        const isOwner = p && p.owner_id === user.id;
        const isRequester = r.requester_id === user.id;
        const role = isOwner ? 'طلب وارد لعقارك' : 'طلب أرسلته';
        const statusOpts = Object.entries(MISAR_RENT_INSPECTION_LABELS).map(([k, v]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${v}</option>`).join('');
        return `<div class="mr-inbox-row">
            <div class="mr-inbox-head">
                <strong>${mrEsc(p ? p.title : 'عقار')}</strong>
                <span class="mr-detail-tag adv">${role}</span>
                <span class="mr-status-pill">${MISAR_RENT_INSPECTION_LABELS[r.status] || r.status}</span>
            </div>
            <div class="mr-inbox-meta">
                <span><i class="fas fa-user"></i> ${mrEsc(r.requester_name)}</span>
                <span><i class="fas fa-calendar"></i> موعد مقترح: ${mrFmtDateTime(r.proposed_at)}</span>
                ${r.message ? `<span><i class="fas fa-comment"></i> ${mrEsc(r.message)}</span>` : ''}
            </div>
            <select onchange="mrUpdateInspectionStatus('${mrEsc(r.id)}','${isOwner ? 'owner' : 'requester'}', this.value)">${statusOpts}</select>
        </div>`;
    }).join('');
}

async function mrUpdateInspectionStatus(id, role, status) {
    const sb = mrSb(), user = mrUser();
    if (!sb || !user) return;
    try {
        const payload = { status, updated_at: new Date().toISOString() };
        if (status === 'accepted' || status === 'rejected') { payload.responded_at = new Date().toISOString(); payload.advertiser_id = user.id; }
        const { error } = await sb.from('misar_rent_inspections').update(payload).eq('id', id);
        if (error) throw error;
        mrToast('تم تحديث حالة الطلب', 'success');
        mrRenderInbox();
    } catch (err) { mrToast('فشل تحديث الحالة: ' + (err.message || err), 'error'); }
}

// ============================================================
// لوحة الإدارة (المؤسس/المدير المرخص)
// ============================================================
async function mrRenderAdmin() {
    const body = document.getElementById('mrAdminBody');
    if (!body) return;
    if (!mrIsAdmin()) { body.innerHTML = '<div class="mr-empty"><i class="fas fa-shield-halved"></i><h3>صلاحية الإدارة مطلوبة</h3></div>'; return; }
    body.innerHTML = '<div class="mr-loading"><i class="fas fa-spinner fa-spin"></i> جاري التحميل...</div>';
    await mrLoadProperties();
    const sb = mrSb();
    const [reportsRes] = await Promise.all([ sb.from('misar_rent_reports').select('*').order('created_at', { ascending: false }) ]);
    const reports = reportsRes.data || [];
    const byStatus = (st) => mrState.properties.filter(p => p.status === st);
    const pending = byStatus('pending_review');
    const published = byStatus('published');
    const rented = byStatus('rented');
    const rejected = byStatus('rejected');
    const propsMap = new Map(mrState.properties.map(p => [p.id, p]));

    const card = (p, actions) => `
        <div class="mr-admin-card">
            <img src="${mrEsc(mrPropertyImage(p))}" alt="">
            <div class="mr-admin-info">
                <strong>${mrEsc(p.title)}</strong>
                <span>${mrEsc(p.advertiser_name || '')} · ${MISAR_RENT_ADVERTISER_LABELS[p.advertiser_type] || p.advertiser_type || ''} · ${mrEsc(p.governorate)}</span>
                <span>${mrMoney(p.price)} ج.م · ${mrEsc(p.advertiser_phone || '')}</span>
            </div>
            <div class="mr-admin-actions">${actions}</div>
        </div>`;

    body.innerHTML = `
        <div class="mr-admin-stats">
            <div><strong>${pending.length}</strong><span>قيد المراجعة</span></div>
            <div><strong>${published.length}</strong><span>منشور</span></div>
            <div><strong>${rented.length}</strong><span>تم تأجيره</span></div>
            <div><strong>${reports.filter(r => r.status === 'open').length}</strong><span>بلاغات مفتوحة</span></div>
        </div>
        <h3 class="mr-admin-sec-title">الإعلانات الجديدة (قيد المراجعة)</h3>
        ${pending.length ? pending.map(p => card(p, `
            <button type="button" class="approve" onclick="mrAdminSetStatus('${mrEsc(p.id)}','published')"><i class="fas fa-check"></i> موافقة</button>
            <button type="button" class="reject" onclick="mrAdminReject('${mrEsc(p.id)}')"><i class="fas fa-times"></i> رفض</button>
            <button type="button" onclick="mrAdminFeature('${mrEsc(p.id)}')"><i class="fas fa-star"></i> مميز</button>
        `)).join('') : '<p class="mr-admin-empty">لا توجد إعلانات بانتظار المراجعة</p>'}
        <h3 class="mr-admin-sec-title">الإعلانات المنشورة</h3>
        ${published.length ? published.map(p => card(p, `
            <button type="button" class="reject" onclick="mrAdminSetStatus('${mrEsc(p.id)}','hidden')"><i class="fas fa-eye-slash"></i> إيقاف/إخفاء</button>
            <button type="button" onclick="mrAdminSetStatus('${mrEsc(p.id)}','rented')"><i class="fas fa-handshake"></i> تم التأجير</button>
        `)).join('') : '<p class="mr-admin-empty">لا توجد إعلانات منشورة</p>'}
        <h3 class="mr-admin-sec-title">العقارات التي تم تأجيرها</h3>
        ${rented.length ? rented.map(p => card(p, `<button type="button" onclick="mrAdminSetStatus('${mrEsc(p.id)}','published')"><i class="fas fa-undo"></i> إعادة نشر</button>`)).join('') : '<p class="mr-admin-empty">لا توجد عقارات مؤجرة</p>'}
        <h3 class="mr-admin-sec-title">البلاغات</h3>
        ${reports.length ? reports.map(r => {
            const pr = propsMap.get(r.property_id);
            return `<div class="mr-admin-report">
                <div><strong>${mrEsc(r.reason)}</strong> <span class="mr-status-pill">${mrEsc(r.status)}</span></div>
                <div class="mr-admin-report-meta">${pr ? `على إعلان: ${mrEsc(pr.title)}` : 'إعلان محذوف'}${r.details ? ' — ' + mrEsc(r.details) : ''}</div>
                <div class="mr-admin-report-actions">
                    ${r.status !== 'dismissed' ? `<button type="button" onclick="mrAdminResolveReport('${mrEsc(r.id)}','dismissed')">رفض البلاغ</button>` : ''}
                    ${r.status !== 'resolved' ? `<button type="button" onclick="mrAdminResolveReport('${mrEsc(r.id)}','resolved')">معالجة البلاغ</button>` : ''}
                </div>
            </div>`;
        }).join('') : '<p class="mr-admin-empty">لا توجد بلاغات</p>'}
    `;
}

async function mrAdminSetStatus(id, status) {
    if (!mrIsAdmin()) { mrToast('صلاحية الإدارة مطلوبة', 'error'); return; }
    const sb = mrSb();
    try {
        const payload = { status, updated_at: new Date().toISOString() };
        if (status === 'published' || status === 'rejected') { payload.reviewed_by = mrUser().id; payload.reviewed_at = new Date().toISOString(); }
        if (status === 'hidden') { payload.rejection_reason = 'أوقفته الإدارة (إعلان مخالف/وهمي)'; }
        const { error } = await sb.from('misar_rent_properties').update(payload).eq('id', id);
        if (error) throw error;
        mrToast('تم تحديث حالة الإعلان', 'success');
        await mrRenderAdmin();
    } catch (err) { mrToast('فشل التحديث: ' + (err.message || err), 'error'); }
}

function mrAdminReject(id) {
    if (!mrIsAdmin()) { mrToast('صلاحية الإدارة مطلوبة', 'error'); return; }
    const reason = prompt('اكتب سبب الرفض الظاهر للمعلن:');
    if (reason === null) return;
    mrAdminSetStatusWithReason(id, 'rejected', reason.trim() || 'مخالف لسياسة النشر');
}

async function mrAdminSetStatusWithReason(id, status, reason) {
    const sb = mrSb();
    try {
        const { error } = await sb.from('misar_rent_properties').update({ status, rejection_reason: reason, reviewed_by: mrUser().id, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id);
        if (error) throw error;
        mrToast('تم الرفض وإبلاغ السبب للمعلن', 'success');
        await mrRenderAdmin();
    } catch (err) { mrToast('فشل الرفض: ' + (err.message || err), 'error'); }
}

async function mrAdminFeature(id) {
    if (!mrIsAdmin()) return;
    const p = mrFindProperty(id);
    if (!p) return;
    const sb = mrSb();
    try {
        const { error } = await sb.from('misar_rent_properties').update({ featured: !p.featured }).eq('id', id);
        if (error) throw error;
        mrToast(!p.featured ? 'تم تمييز الإعلان' : 'تم إلغاء التمييز', 'success');
        await mrRenderAdmin();
    } catch (err) { mrToast(err.message || 'خطأ', 'error'); }
}

async function mrAdminResolveReport(id, status) {
    if (!mrIsAdmin()) return;
    const sb = mrSb();
    try {
        const { error } = await sb.from('misar_rent_reports').update({ status, reviewed_by: mrUser().id, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id);
        if (error) throw error;
        mrToast('تم تحديث البلاغ', 'success');
        await mrRenderAdmin();
    } catch (err) { mrToast(err.message || 'خطأ', 'error'); }
}

// ============================================================
// فتح الشاشة + التهيئة
// ============================================================
function goBackFromMisarRent() {
    if (typeof goBack === 'function') { goBack(); return; }
    if (typeof showScreen === 'function') showScreen('servicesScreen');
}

async function initMisarRentScreen() {
    // لو المؤسس غلق قسم MISAR RENT ⇒ ممنوع الدخول لأي حد (حتى بالرابط/الدوال)
    if (typeof window.isMisarRentClosed === 'function') {
        if (await window.isMisarRentClosed()) {
            if (typeof showToast === 'function') showToast('قسم MISAR RENT غير متاح حاليًا', 'error');
            if (typeof showScreen === 'function') showScreen('homeScreen');
            return;
        }
    }
    mrPopulateGovernorateSelects();
    // ملء اختيارات الغرف/التأثيث/نوع الإعلان (مرة واحدة)
    const typeSel = document.getElementById('mrTypeFilter');
    if (typeSel && typeSel.options.length <= 1) {
        MISAR_RENT_CATEGORIES.forEach(c => { const o = document.createElement('option'); o.value = c.key; o.textContent = c.name; typeSel.appendChild(o); });
    }
    const addType = document.querySelector('#mrAddPropertyForm select[name="property_type"]');
    if (addType && addType.options.length <= 1) {
        MISAR_RENT_CATEGORIES.forEach(c => { const o = document.createElement('option'); o.value = c.key; o.textContent = c.name; addType.appendChild(o); });
    }
    // عرض تبويب الإدارة فقط للإدارة
    const adminTab = document.getElementById('mrAdminTabBtn');
    if (adminTab) adminTab.style.display = mrIsAdmin() ? '' : 'none';
    await mrRefresh();
    mrRenderMyListings();
    if (mrState.activeTab === 'inbox') mrRenderInbox();
    if (mrState.activeTab === 'admin' && mrIsAdmin()) mrRenderAdmin();
}

// تُستدعى من showScreen عند فتح misarRentScreen
window.__misarRentOnScreen = function () {
    if (typeof initMisarRentScreen === 'function') initMisarRentScreen();
};

// ربط أحداث تغيير المحافظة → المراكز
function mrBindEvents() {
    const gov = document.getElementById('mrGovernorate');
    if (gov) gov.addEventListener('change', () => mrPopulateCenterSelects('mrGovernorate', 'mrCenterFilter'));
    const addGov = document.getElementById('mrAddGovernorate');
    if (addGov) addGov.addEventListener('change', () => mrPopulateCenterSelects('mrAddGovernorate', 'mrAddCenter'));
    const hGov = document.getElementById('mrHousingGov');
    if (hGov) hGov.addEventListener('change', () => mrPopulateCenterSelects('mrHousingGov', 'mrHousingCenter'));
    // عند إدخال نص في البحث — تصفية فورية
    const q = document.getElementById('mrSearchQuery');
    if (q) q.addEventListener('input', filterMisarRentProperties);
}

// استدعاءات عالمية (onclick في HTML)
window.goBackFromMisarRent = goBackFromMisarRent;
window.renderMisarRentCategories = renderMisarRentCategories;
window.chooseMisarRentCategory = chooseMisarRentCategory;
window.renderMisarRentProperties = renderMisarRentProperties;
window.filterMisarRentProperties = filterMisarRentProperties;
window.toggleMisarRentFavorite = toggleMisarRentFavorite;
window.showMisarRentFavorites = showMisarRentFavorites;
window.openMisarRentProperty = openMisarRentProperty;
window.closeMisarRentProperty = closeMisarRentProperty;
window.mrGalleryGo = mrGalleryGo;
window.mrGallerySlide = mrGallerySlide;
window.mrCallAdvertiser = mrCallAdvertiser;
window.openMisarRentInspection = openMisarRentInspection;
window.closeMisarRentInspection = closeMisarRentInspection;
window.submitMisarRentInspection = submitMisarRentInspection;
window.openMisarRentReport = openMisarRentReport;
window.closeMisarRentReport = closeMisarRentReport;
window.submitMisarRentReport = submitMisarRentReport;
window.openMisarRentAddProperty = openMisarRentAddProperty;
window.closeMisarRentAddProperty = closeMisarRentAddProperty;
window.mrHandleImageSelect = mrHandleImageSelect;
window.mrRemoveExistingImage = mrRemoveExistingImage;
window.mrRemoveLocalImage = mrRemoveLocalImage;
window.submitMisarRentAddProperty = submitMisarRentAddProperty;
window.openMisarRentHousingRequest = openMisarRentHousingRequest;
window.closeMisarRentHousingRequest = closeMisarRentHousingRequest;
window.submitMisarRentHousingRequest = submitMisarRentHousingRequest;
window.mrSwitchTab = mrSwitchTab;
window.mrRenderMyListings = mrRenderMyListings;
window.mrRenderInbox = mrRenderInbox;
window.mrRenderAdmin = mrRenderAdmin;
window.mrSetPropertyStatus = mrSetPropertyStatus;
window.mrDeleteProperty = mrDeleteProperty;
window.mrUpdateInspectionStatus = mrUpdateInspectionStatus;
window.mrAdminSetStatus = mrAdminSetStatus;
window.mrAdminReject = mrAdminReject;
window.mrAdminFeature = mrAdminFeature;
window.mrAdminResolveReport = mrAdminResolveReport;
window.initMisarRentScreen = initMisarRentScreen;
window.mrRefresh = mrRefresh;
window.mrState = mrState;

document.addEventListener('DOMContentLoaded', () => {
    mrBindEvents();
    renderMisarRentCategories();
});
