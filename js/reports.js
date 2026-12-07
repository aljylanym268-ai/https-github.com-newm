// =====================================================================
// MISAR SYSTEMS — نظام البلاغات (Reports)
// يعتمد على جدول public.reports الموجود + ACTIVATE_reports_system.sql
// - زر إبلاغ في المنتجات والطلبات وصفحات المستخدمين
// - اختيار نوع البلاغ + تفاصيل + صورة
// - لوحة إدارة داخل لوحة المؤسس
// - صاحب البلاغ لا يعدّل ولا يحذف بعد الإرسال
// =====================================================================

// ===== أنواع البلاغات =====
const MISAR_REPORT_CATEGORIES = [
    { key: 'fake_product', label: 'منتج وهمي أو مخالف' },
    { key: 'fraud', label: 'غش أو احتيال' },
    { key: 'abuse', label: 'إيذاء أو مضايقة' },
    { key: 'order_problem', label: 'مشكلة في طلب' },
    { key: 'account_issue', label: 'مشكلة في حساب' },
    { key: 'other', label: 'أخرى' }
];

const MISAR_REPORT_STATUSES = {
    new: { label: 'جديد', color: '#2196f3' },
    in_review: { label: 'قيد المراجعة', color: '#ff9800' },
    action_taken: { label: 'تم اتخاذ إجراء', color: '#4caf50' },
    rejected: { label: 'مرفوض', color: '#f44336' },
    closed: { label: 'مغلق', color: '#757575' },
    // قيم قديمة محتملة (للعرض فقط)
    pending: { label: 'قيد المراجعة', color: '#ff9800' },
    approved: { label: 'مقبول', color: '#4caf50' }
};

const MISAR_REPORT_TARGET_TYPES = {
    product: 'منتج',
    order: 'طلب',
    user: 'مستخدم',
    seller: 'بائع',
    delivery: 'مندوب',
    other: 'أخرى'
};

// ===== حالة عامة =====
let misarReportModalTarget = null;   // { targetType, targetId, targetLabel }
let misarReportModalImage = null;    // dataURL بعد الضغط

// =====================================================================
// 1) نافذة إرسال البلاغ
// =====================================================================
function misarOpenReportModal(targetType, targetId, targetLabel) {
    if (!appState.user) {
        showToast('سجّل دخولك أولاً حتى تستطيع الإبلاغ', 'error');
        return;
    }
    if (!supabaseClient) {
        showToast('تعذّر الاتصال بقاعدة البيانات', 'error');
        return;
    }
    misarReportModalTarget = {
        targetType: String(targetType || 'other'),
        targetId: targetId || null,
        targetLabel: targetLabel || ''
    };
    misarReportModalImage = null;

    // بناء/تحديث النافذة
    let modal = document.getElementById('misarReportModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'misarReportModal';
        modal.style.cssText = 'position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.55); padding:16px;';
        document.body.appendChild(modal);
    }

    const catsHtml = MISAR_REPORT_CATEGORIES.map(c =>
        `<option value="${c.key}">${c.label}</option>`
    ).join('');

    modal.innerHTML = `
        <div style="background:#fff; border-radius:18px; max-width:480px; width:100%; max-height:90vh; overflow-y:auto; padding:20px; font-family:'Cairo',sans-serif;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                <h3 style="margin:0; color:#1a237e; font-size:1.15rem;"><i class="fas fa-flag" style="color:#e53935;"></i> إبلاغ عن
                    ${misarReportModalTarget.targetLabel ? `<span style="color:#555; font-size:0.95rem;">${escapeHTML(misarReportModalTarget.targetLabel)}</span>` : ''}
                </h3>
                <button onclick="misarCloseReportModal()" style="border:none; background:none; font-size:1.3rem; cursor:pointer; color:#777;">&times;</button>
            </div>

            <label style="display:block; font-weight:700; color:#333; margin-bottom:6px; font-size:0.9rem;">نوع البلاغ</label>
            <select id="misarReportCategory" style="width:100%; padding:10px 12px; border:1.5px solid #ddd; border-radius:10px; margin-bottom:14px; font-family:inherit;">
                ${catsHtml}
            </select>

            <label style="display:block; font-weight:700; color:#333; margin-bottom:6px; font-size:0.9rem;">التفاصيل</label>
            <textarea id="misarReportDetails" rows="4" placeholder="اشرح المشكلة بالتفصيل..."
                style="width:100%; padding:10px 12px; border:1.5px solid #ddd; border-radius:10px; margin-bottom:14px; font-family:inherit; resize:vertical;"></textarea>

            <label style="display:block; font-weight:700; color:#333; margin-bottom:6px; font-size:0.9rem;">إرفاق صورة (اختياري)</label>
            <input type="file" id="misarReportImageInput" accept="image/*" onchange="misarReportImageChanged(this)"
                style="margin-bottom:8px; font-size:0.85rem;">
            <div id="misarReportImagePreview" style="margin-bottom:14px;"></div>

            <div style="display:flex; gap:8px;">
                <button onclick="misarSubmitReport()" id="misarReportSubmitBtn"
                    style="flex:1; background:#e53935; color:#fff; border:none; padding:12px; border-radius:25px; font-weight:800; cursor:pointer; font-family:inherit;">
                    <i class="fas fa-paper-plane"></i> إرسال البلاغ
                </button>
                <button onclick="misarCloseReportModal()"
                    style="background:#eee; color:#333; border:none; padding:12px 20px; border-radius:25px; font-weight:700; cursor:pointer; font-family:inherit;">
                    إلغاء
                </button>
            </div>
        </div>
    `;
    modal.style.display = 'flex';
}

function misarCloseReportModal() {
    const modal = document.getElementById('misarReportModal');
    if (modal) modal.style.display = 'none';
    misarReportModalTarget = null;
    misarReportModalImage = null;
}

// =====================================================================
// 2) اختيار ومعاينة الصورة
// =====================================================================
async function misarReportImageChanged(input) {
    const file = (input.files || [])[0];
    if (!file) return;
    try {
        // نستخدم دالة الضغط الموجودة في المشروع إن توفرت
        const compressed = (typeof compressImage === 'function')
            ? await compressImage(file, 0.7)
            : file;
        misarReportModalImage = compressed;
        const preview = document.getElementById('misarReportImagePreview');
        if (preview) {
            const url = URL.createObjectURL(compressed);
            preview.innerHTML = `<img src="${url}" style="max-width:100%; max-height:160px; border-radius:10px; border:1px solid #ddd;">`;
        }
    } catch (e) {
        console.error('report image:', e);
        showToast('تعذّر معالجة الصورة', 'error');
    }
}

// =====================================================================
// 3) رفع الصورة إلى التخزين
// =====================================================================
async function misarUploadReportImage(reportKey) {
    if (!misarReportModalImage) return null;
    const ext = (misarReportModalImage.type || 'image/jpeg').split('/')[1] || 'jpg';
    const filePath = `reports/${reportKey}-${Date.now()}.${ext}`;
    try {
        // نجرّب رفع على bucket موجود؛ إن لم يوجد نكمل بدون صورة
        const { error } = await supabaseClient.storage
            .from('report-images')
            .upload(filePath, misarReportModalImage, { cacheControl: '3600', upsert: false });
        if (error) {
            console.warn('رفع صورة البلاغ فشل:', error.message);
            return null; // لا نوقف البلاغ لأن الصورة اختيارية
        }
        const { data } = supabaseClient.storage.from('report-images').getPublicUrl(filePath);
        return data?.publicUrl || null;
    } catch (e) {
        console.warn('رفع صورة البلاغ فشل:', e.message);
        return null;
    }
}

// =====================================================================
// 4) إرسال البلاغ
// =====================================================================
async function misarSubmitReport() {
    if (!appState.user || !misarReportModalTarget) return;
    const categoryEl = document.getElementById('misarReportCategory');
    const detailsEl = document.getElementById('misarReportDetails');
    const btn = document.getElementById('misarReportSubmitBtn');
    const category = categoryEl ? categoryEl.value : 'other';
    const details = (detailsEl ? detailsEl.value : '').trim();

    if (details.length < 5) {
        showToast('اكتب تفاصيل البلاغ (5 أحرف على الأقل)', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإرسال...'; }

    try {
        // رقم بلاغ مؤقت قبل الإرسال (يُستخدم في مسار الصورة)
        const tmpKey = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const imageUrl = await misarUploadReportImage(tmpKey);
        const categoryLabel = MISAR_REPORT_CATEGORIES.find(c => c.key === category)?.label || 'بلاغ';

        // الحقول الجديدة (category/details/image_url) قد لا تكون موجودة قبل
        // تنفيذ ACTIVATE_reports_system.sql. لذلك نبني المحاولة الأولى بالحقول
        // الكاملة، ونسجل تراجعاً تلقائياً على الأعمدة الأساسية (description/reason)
        // حتى لا يفشل إرسال البلاغ إطلاقاً.
        const fullPayload = {
            reporter_id: appState.user.id,
            target_type: misarReportModalTarget.targetType,
            target_id: misarReportModalTarget.targetId,
            category: category,
            reason: categoryLabel,
            details: details,
            description: '[' + categoryLabel + ']\n' + details + (imageUrl ? '\n📎 صورة: ' + imageUrl : ''),
            image_url: imageUrl,
            status: 'new'
        };

        let data = null;
        let error = null;
        ({ data, error } = await supabaseClient
            .from('reports')
            .insert(fullPayload)
            .select()
            .maybeSingle());

        // إعادة المحاولة على الأعمدة الأساسية فقط إن كانت الأعمدة الجديدة غير موجودة
        if (error && /column|schema cache|Could not find/i.test(error.message || '')) {
            console.warn('بلاغ: الأعمدة الجديدة غير موجودة، إعادة المحاولة بالأعمدة الأساسية:', error.message);
            const basicPayload = {
                reporter_id: appState.user.id,
                target_type: misarReportModalTarget.targetType,
                target_id: misarReportModalTarget.targetId,
                reason: categoryLabel + ': ' + details.slice(0, 200),
                description: '[القسم: ' + categoryLabel + ']\n' + details + (imageUrl ? '\n📎 صورة: ' + imageUrl : ''),
                status: 'new'
            };
            ({ data, error } = await supabaseClient
                .from('reports')
                .insert(basicPayload)
                .select()
                .maybeSingle());
        }

        if (error) throw error;

        showToast('تم إرسال البلاغ بنجاح ✅ رقم البلاغ #' + ((data && data.report_no) || data.id.slice(0, 8)), 'success');
        misarCloseReportModal();

        // إشعار المؤسس عبر واتساب (غير مُشترَط)
        try {
            if (typeof supabaseClient.functions.invoke === 'function') {
                supabaseClient.functions.invoke('misar-founder-notify', {
                    body: {
                        event_type: 'complaint_new',
                        event_key: 'report:' + data.id,
                        payload: {}
                    }
                }).catch(() => { }); // لا نوقف المستخدم إن فشل الإشعار
            }
        } catch (e) { /* الإشعار اختياري فقط */ }

    } catch (err) {
        console.error('submit report error:', err);
        showToast('فشل إرسال البلاغ: ' + (err.message || 'خطأ'), 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> إرسال البلاغ'; }
    }
}

// =====================================================================
// 5) أزرار الإبلاغ في الواجهة
// =====================================================================

// 5.1 زر على تفاصيل المنتج (يُستدعى من openProductDetail)
function misarReportProductButton(product) {
    if (!product) return '';
    return `
        <button class="misar-report-btn" onclick="event.stopPropagation(); misarOpenReportModal('product','${product.id}','${escapeHTML(product.name || 'منتج')}')"
            style="margin-top:10px; background:#fff5f5; color:#e53935; border:1.5px solid #ffcdd2; padding:8px 16px; border-radius:25px; font-weight:700; cursor:pointer; font-family:inherit; font-size:0.88rem;">
            <i class="fas fa-flag"></i> إبلاغ عن هذا المنتج
        </button>
    `;
}

// 5.2 زر على بطاقة الطلب (يُستدعى من createBuyerOrderCard)
function misarReportOrderButton(order) {
    if (!order) return '';
    const prodName = (order.products && order.products.name) || 'طلب';
    return `
        <button class="misar-report-btn" onclick="misarOpenReportModal('order','${order.id}','طلب #${order.id.slice(0, 8)}')"
            style="margin-top:6px; background:#fff5f5; color:#e53935; border:1.5px solid #ffcdd2; padding:6px 14px; border-radius:20px; font-weight:700; cursor:pointer; font-family:inherit; font-size:0.82rem;">
            <i class="fas fa-flag"></i> إبلاغ عن هذا الطلب
        </button>
    `;
}

// 5.3 زر على الملف الشخصي للمستخدم الحالي (صفحة الملف)
function misarReportAccountButton() {
    if (!appState.user) return '';
    return `
        <button onclick="misarOpenReportModal('user','${appState.user.id}','حسابي')"
            style="background:#fff5f5; color:#e53935; border:1.5px solid #ffcdd2; padding:10px 18px; border-radius:25px; font-weight:700; cursor:pointer; font-family:inherit; font-size:0.9rem;">
            <i class="fas fa-flag"></i> الإبلاغ عن مشكلة في الحساب
        </button>
    `;
}

// =====================================================================
// 6) لوحة إدارة البلاغات داخل لوحة المؤسس
// =====================================================================
let misarReportsFilter = { query: '', status: 'all' };
let misarAllReportsCache = [];

// أضفها كدالة تبويب إضافية تُستدعى من لوحة المؤسس
async function misarLoadReportsAdmin() {
    // صلاحيات الإدارة: تُقرأ من قاعدة البيانات مباشرة (ليس من appState)
    let canManage = false;
    try {
        const canManageRes = await supabaseClient.rpc('misar_can_manage_reports');
        canManage = canManageRes?.data === true || canManageRes === true;
    } catch (e) {
        console.warn('misar_can_manage_reports RPC فشل:', e.message || e);
    }
    // fallback محلي: لو فشل RPC لأي سبب، نفحص نوع الحساب من الجلسة
    if (!canManage && appState.userData) {
        canManage = appState.userData.account_type === 'founder' || appState.userData.account_type === 'general_manager';
    }

    // صلاحية حذف البلاغات — من دالة RLS الآمنة misar_can_delete_reports()
    let canDelete = false;
    try {
        const del = await supabaseClient.rpc('misar_can_delete_reports');
        canDelete = del?.data === true || del === true;
    } catch (e) {
        // الدالة غير موجودة بعد (SQL لم يُنفّذ): نرجع لفحص محلي احتياطي
        canDelete = appState.userData?.account_type === 'founder';
    }
    if (appState.userData?.account_type === 'founder') canDelete = true; // المؤسس دائماً
    window._misarCanDeleteReports = canDelete;

    // نستعلم بدون ربط FK (المشروع لا يملك علاقة أجنبية بين reports و user_data)
    // ثم نجلب بيانات المُبلِّغين في استعلام ثانٍ وندمجها يدوياً.
    const { data: reports, error: repErr } = await supabaseClient
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(canManage ? 500 : 200);

    if (repErr) {
        console.error('reports load:', repErr);
        misarAllReportsCache = [];
        misarRenderReportsTable();
        showToast('تعذّر تحميل البلاغات: ' + (repErr.message || ''), 'error');
        return;
    }

    const list = reports || [];
    const reporterIds = [...new Set(list.map(r => r.reporter_id).filter(Boolean))];
    let reporterMap = new Map();
    if (reporterIds.length) {
        // نجرب الأعمدة الكاملة، ونتدرج للأعمدة المؤكدة فقط (نفس نمط fetchSellerProfiles)
        const columnSets = [
            'id, name, email, phone, account_type, image_url',
            'id, name, email, phone, account_type',
            'id, name, email, phone',
            'id, name, email',
            'id, name'
        ];
        for (const cols of columnSets) {
            const { data: users, error: uErr } = await supabaseClient
                .from('user_data')
                .select(cols)
                .in('id', reporterIds);
            if (!uErr && users) {
                reporterMap = new Map(users.map(u => [u.id, u]));
                break;
            }
        }
    }

    list.forEach(r => {
        r.reporter = reporterMap.get(r.reporter_id) || null;
    });
    // ضمان إضافي: لا تعرض المؤرشفة في لوحة الإدارة حتى لو رجعت السياسة القديمة
    misarAllReportsCache = list.filter(r => r.archived_by_admin !== true);
    misarRenderReportsTable();
}

// حذف من الإدارة = أرشفة فقط (يختفي من لوحة الإدارة، ويبقى ظاهراً عند صاحبه)
async function misarDeleteReport(id) {
    if (!window._misarCanDeleteReports) {
        showToast('ليس لديك صلاحية حذف البلاغات', 'error');
        return;
    }
    if (!confirm('سيتم إزالة البلاغ من لوحة الإدارة فقط. سيبقى ظاهراً عند صاحبه في "بلاغاتي". متابعة؟')) return;
    try {
        const { data, error } = await supabaseClient
            .from('reports')
            .update({ archived_by_admin: true })
            .eq('id', id)
            .select();
        if (error) throw error;
        if (!data || data.length === 0) {
            showToast('لم تتم الأرشفة — صلاحيات RLS منعتها من الخادم', 'error');
            return;
        }
        misarAllReportsCache = misarAllReportsCache.filter(r => r.id !== id);
        showToast('تم إزالة البلاغ من الإدارة — ما زال ظاهراً عند صاحبه', 'success');
        misarRenderReportsTable();
    } catch (err) {
        console.error('archive report:', err);
        showToast('فشل: ' + (err.message || 'خطأ'), 'error');
    }
}

// حذف من العميل = حذف نهائي لبلاغه هو فقط
async function misarDeleteMyReport(id) {
    if (!confirm('هل تريد حذف هذا البلاغ نهائياً؟ لا يمكن التراجع.')) return;
    try {
        const { data, error } = await supabaseClient
            .from('reports')
            .delete()
            .eq('id', id)
            .select();
        if (error) throw error;
        if (!data || data.length === 0) {
            showToast('لم يتم الحذف — صلاحيات RLS منعته من الخادم', 'error');
            return;
        }
        showToast('تم حذف بلاغك نهائياً', 'success');
        misarRenderMyReportsList('misarMyReportsList');
    } catch (err) {
        console.error('delete my report:', err);
        showToast('فشل الحذف: ' + (err.message || 'خطأ'), 'error');
    }
}
window.misarDeleteMyReport = misarDeleteMyReport;
window.misarDeleteReport = misarDeleteReport;

function misarFilterReportsList() {
    const input = document.getElementById('misarReportsSearch');
    misarReportsFilter.query = input ? input.value.trim().toLowerCase() : '';
    misarRenderReportsTable();
}

function misarFilterReportsByStatus(status) {
    misarReportsFilter.status = status;
    document.querySelectorAll('#misarReportsStatusBtns .filter-btn').forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`#misarReportsStatusBtns .filter-btn[data-status="${status}"]`);
    if (btn) btn.classList.add('active');
    misarRenderReportsTable();
}

function misarRenderReportsTable() {
    const tbody = document.getElementById('misarReportsTableBody');
    if (!tbody) return;
    const { query, status } = misarReportsFilter;

    const filtered = misarAllReportsCache.filter(r => {
        const q = query;
        const matchQ = !q ||
            (r.details || '').toLowerCase().includes(q) ||
            (r.reason || '').toLowerCase().includes(q) ||
            (r.category || '').toLowerCase().includes(q) ||
            (r.reporter?.name || '').toLowerCase().includes(q) ||
            (r.reporter?.email || '').toLowerCase().includes(q) ||
            String(r.report_no || '').includes(q);
        const matchS = status === 'all' || r.status === status;
        return matchQ && matchS;
    });

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:20px; color:#888;">لا توجد بلاغات${query || status !== 'all' ? ' مطابقة للبحث' : ''}</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map(r => {
        const st = MISAR_REPORT_STATUSES[r.status] || { label: r.status || 'غير معروف', color: '#777' };
        const cat = misarReportCategoryLabel(r);
        const tt = MISAR_REPORT_TARGET_TYPES[r.target_type] || r.target_type || '—';
        const imgUrl = misarReportImageUrl(r);
        const detailsText = misarReportDetailsText(r);
        return `<tr style="border-bottom:1px solid #eee;">
            <td style="padding:10px; font-weight:800; color:#1a237e;">#${r.report_no || r.id.slice(0, 8)}</td>
            <td style="padding:10px;">
                <div style="font-weight:700;">${escapeHTML(r.reporter?.name || 'غير معروف')}</div>
                <div style="font-size:0.8rem; color:#888;">${escapeHTML(r.reporter?.email || '')}</div>
                ${r.reporter?.phone ? `<div style="font-size:0.82rem; margin-top:3px;"><a href="tel:${escapeHTML(r.reporter.phone)}" style="color:#1a73e8; text-decoration:none;"><i class="fas fa-phone"></i> ${escapeHTML(r.reporter.phone)}</a></div>` : ''}
            </td>
            <td style="padding:10px;">
                <div style="font-weight:700;">${escapeHTML(cat)}</div>
                <div style="font-size:0.8rem; color:#888;">${escapeHTML(tt)} ${r.target_id ? '· #' + String(r.target_id).slice(0, 8) : ''}</div>
            </td>
            <td style="padding:10px; max-width:180px;">
                <div style="font-size:0.88rem; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${escapeHTML(detailsText)}</div>
                ${imgUrl ? `<a href="${imgUrl}" target="_blank" style="font-size:0.8rem; color:#1a73e8;"><i class="fas fa-image"></i> صورة مرفقة</a>` : ''}
            </td>
            <td style="padding:10px;">
                <span style="background:${st.color}22; color:${st.color}; padding:4px 12px; border-radius:14px; font-weight:700; font-size:0.82rem; white-space:nowrap;">${st.label}</span>
                <div style="font-size:0.75rem; color:#888; margin-top:4px;">${new Date(r.created_at).toLocaleDateString('ar-EG')}</div>
            </td>
            <td style="padding:10px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn-sm view" onclick="misarViewReport('${r.id}')" title="عرض"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm approve" onclick="misarSetReportStatus('${r.id}','in_review')" title="قيد المراجعة"><i class="fas fa-search"></i></button>
                    <button class="btn-sm approve" onclick="misarSetReportStatus('${r.id}','action_taken')" title="اتخاذ إجراء"><i class="fas fa-check"></i></button>
                    <button class="btn-sm reject"  onclick="misarSetReportStatus('${r.id}','rejected')" title="رفض"><i class="fas fa-times"></i></button>
                    <button class="btn-sm suspend" onclick="misarSetReportStatus('${r.id}','closed')" title="إغلاق"><i class="fas fa-lock"></i></button>
                    ${window._misarCanDeleteReports ? `<button class="btn-sm delete" onclick="misarDeleteReport('${r.id}')" title="حذف نهائي" style="background:#ffebee; color:#c62828;"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </td>
        </tr>`;
    }).join('');
}

// =====================================================================
// 7) عرض/مراجعة/رد بلاغ
// =====================================================================
function misarFindReport(id) {
    return misarAllReportsCache.find(r => r.id === id);
}

// استخراج نص التفاصيل من أي نسخة من صف البلاغ (يدعم الأعمدة الجديدة أو description)
function misarReportDetailsText(r) {
    if (!r) return '';
    if (r.details) return r.details;
    let d = r.description || '';
    // إزالة البادئة [النوع] والسطر الجديد إن وجدت
    d = d.replace(/^\[[^\]]*\]\s*\n?/, '');
    d = d.replace(/\n\p{Emoji_Presentation}?\s*صورة:.*$/u, '');
    return d.trim();
}

// استخراج نوع البلاغ (category أو من reason/description)
function misarReportCategoryLabel(r) {
    if (!r) return '—';
    if (r.category) {
        return MISAR_REPORT_CATEGORIES.find(c => c.key === r.category)?.label || r.category;
    }
    const src = (r.reason || '') + ' ' + (r.description || '');
    const found = MISAR_REPORT_CATEGORIES.find(c => src.includes(c.label));
    return found ? found.label : (r.reason || '—');
}

// استخراج رابط الصورة (من image_url أو من description)
function misarReportImageUrl(r) {
    if (!r) return null;
    if (r.image_url) return r.image_url;
    const m = (r.description || '').match(/صورة:\s*(https?:\/\/\S+)/);
    return m ? m[1] : null;
}

function misarViewReport(id) {
    const r = misarFindReport(id);
    if (!r) { showToast('البلاغ غير موجود', 'error'); return; }
    const st = MISAR_REPORT_STATUSES[r.status] || { label: r.status || '—', color: '#777' };
    const canManage = (typeof misarIsFounder === 'function' && misarIsFounder()) ||
        (appState.userData && (appState.userData.account_type === 'founder' || appState.userData.account_type === 'general_manager'));
    let modal = document.getElementById('misarReportModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'misarReportModal';
        modal.style.cssText = 'position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.55); padding:16px;';
        document.body.appendChild(modal);
    }
    modal.innerHTML = `
        <div style="background:#fff; border-radius:18px; max-width:520px; width:100%; max-height:90vh; overflow-y:auto; padding:20px; font-family:'Cairo',sans-serif;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <h3 style="margin:0; color:#1a237e;"><i class="fas fa-flag" style="color:#e53935;"></i> مراجعة البلاغ #${r.report_no || r.id.slice(0, 8)}</h3>
                <button onclick="misarCloseReportModal()" style="border:none; background:none; font-size:1.3rem; cursor:pointer; color:#777;">&times;</button>
            </div>

            <div style="background:#f8f9fa; border-radius:12px; padding:14px; margin-bottom:14px;">
                <div style="margin-bottom:10px;"><strong>النوع:</strong> ${escapeHTML(misarReportCategoryLabel(r))}
                    · <strong>عن:</strong> ${escapeHTML(MISAR_REPORT_TARGET_TYPES[r.target_type] || r.target_type || '—')}
                </div>
                <div style="margin-bottom:10px;"><strong>المُبلِّغ:</strong> ${escapeHTML(r.reporter?.name || 'غير معروف')} ${r.reporter?.email ? `<span style="color:#888; font-size:0.85rem;">(${escapeHTML(r.reporter.email)})</span>` : ''}</div>
                <div style="margin-bottom:10px;"><strong>الحالة:</strong> <span style="background:${st.color}22; color:${st.color}; padding:3px 10px; border-radius:12px; font-weight:700;">${st.label}</span></div>
                <div style="margin-bottom:10px;"><strong>التاريخ:</strong> ${new Date(r.created_at).toLocaleString('ar-EG')}</div>
                <div style="margin-bottom:10px;"><strong>التفاصيل:</strong><br>${escapeHTML(misarReportDetailsText(r))}</div>
                ${(() => { const u = misarReportImageUrl(r); return u ? `<div><strong>الصورة المرفقة:</strong><br><a href="${u}" target="_blank"><img src="${u}" style="max-width:100%; max-height:200px; border-radius:10px; margin-top:6px;"></a></div>` : ''; })()}
                ${r.admin_action ? `<div style="margin-top:10px;"><strong>الإجراء المتخذ:</strong> ${escapeHTML(r.admin_action)}</div>` : ''}
                ${r.admin_reply ? `<div style="margin-top:10px; background:#e8f5e9; padding:10px; border-radius:10px;"><strong>رد الإدارة:</strong> ${escapeHTML(r.admin_reply)}</div>` : ''}
            </div>

            ${canManage ? `
                <label style="display:block; font-weight:700; color:#333; margin-bottom:6px; font-size:0.9rem;">الإجراء المتخذ</label>
                <input type="text" id="misarReportAdminAction" value="${escapeHTML(r.admin_action || '')}" placeholder="مثال: تم حذف المنتج / تحذير البائع / إلخ"
                    style="width:100%; padding:10px 12px; border:1.5px solid #ddd; border-radius:10px; margin-bottom:12px; font-family:inherit;">

                <label style="display:block; font-weight:700; color:#333; margin-bottom:6px; font-size:0.9rem;">الرد على صاحب البلاغ</label>
                <textarea id="misarReportAdminReply" rows="3" placeholder="اكتب ردك هنا (يظهر للمُبلِّغ في بلاغاته)"
                    style="width:100%; padding:10px 12px; border:1.5px solid #ddd; border-radius:10px; margin-bottom:14px; font-family:inherit; resize:vertical;">${escapeHTML(r.admin_reply || '')}</textarea>

                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button onclick="misarSaveReportReview('${r.id}','in_review')"
                        style="flex:1; background:#ff9800; color:#fff; border:none; padding:10px; border-radius:20px; font-weight:800; cursor:pointer; font-family:inherit;">قيد المراجعة</button>
                    <button onclick="misarSaveReportReview('${r.id}','action_taken')"
                        style="flex:1; background:#4caf50; color:#fff; border:none; padding:10px; border-radius:20px; font-weight:800; cursor:pointer; font-family:inherit;">اتخاذ إجراء</button>
                    <button onclick="misarSaveReportReview('${r.id}','rejected')"
                        style="flex:1; background:#f44336; color:#fff; border:none; padding:10px; border-radius:20px; font-weight:800; cursor:pointer; font-family:inherit;">رفض</button>
                    <button onclick="misarSaveReportReview('${r.id}','closed')"
                        style="flex:1; background:#757575; color:#fff; border:none; padding:10px; border-radius:20px; font-weight:800; cursor:pointer; font-family:inherit;">إغلاق</button>
                    ${window._misarCanDeleteReports ? `<button onclick="misarDeleteReport('${r.id}')"
                        style="flex:1; background:#c62828; color:#fff; border:none; padding:10px; border-radius:20px; font-weight:800; cursor:pointer; font-family:inherit;"><i class="fas fa-trash"></i> حذف</button>` : ''}
                </div>
            ` : `
                <div style="background:#f0f4ff; padding:12px; border-radius:10px; color:#555; font-size:0.9rem;">
                    بلاغك في المراجعة من إدارة MISAR SYSTEMS. ستظهر لك أي رد أو إجراء هنا في نفس المكان.
                </div>
            `}
        </div>
    `;
    modal.style.display = 'flex';
}

async function misarSaveReportReview(id, newStatus) {
    const actionEl = document.getElementById('misarReportAdminAction');
    const replyEl = document.getElementById('misarReportAdminReply');
    const adminAction = actionEl ? actionEl.value.trim() : '';
    const adminReply = replyEl ? replyEl.value.trim() : '';

    const existing = misarFindReport(id) || {};
    // نبني النص الكامل كنسخة احتياطية داخل description (العمود المؤكد وجوده)
    const descLines = [];
    if (adminAction) descLines.push('🔧 الإجراء: ' + adminAction);
    if (adminReply) descLines.push('💬 رد الإدارة: ' + adminReply);
    const baseDesc = existing.description || ('[' + misarReportCategoryLabel(existing) + ']\n' + misarReportDetailsText(existing));
    const strippedDesc = baseDesc.split('\n🔧 الإجراء:')[0].split('\n💬 رد الإدارة:')[0];
    const fallbackDescription = strippedDesc + (descLines.length ? '\n' + descLines.join('\n') : '');

    const fullUpdates = {
        status: newStatus,
        admin_action: adminAction || null,
        admin_reply: adminReply || null,
        reviewed_by: appState.user ? appState.user.id : null,
        reviewed_at: new Date().toISOString()
    };

    try {
        let data = null, error = null;
        ({ data, error } = await supabaseClient
            .from('reports').update(fullUpdates).eq('id', id).select().maybeSingle());

        // إن لم تكن الأعمدة الجديدة موجودة، احفظ الحالة + النص في description
        if (error && /column|schema cache|Could not find/i.test(error.message || '')) {
            ({ data, error } = await supabaseClient
                .from('reports')
                .update({ status: newStatus, description: fallbackDescription })
                .eq('id', id).select().maybeSingle());
        }

        if (error) throw error;
        if (!data) throw new Error('تعذّر التحديث — تأكد من صلاحيات المؤسس/المدير (RLS).');

        // تحديث الكاش
        const idx = misarAllReportsCache.findIndex(r => r.id === id);
        if (idx >= 0) misarAllReportsCache[idx] = { ...misarAllReportsCache[idx], ...fullUpdates, description: (data.description || fallbackDescription) };

        const stLabel = MISAR_REPORT_STATUSES[newStatus]?.label || newStatus;
        showToast('تم تحديث البلاغ إلى: ' + stLabel, 'success');
        misarCloseReportModal();
        misarRenderReportsTable();
    } catch (err) {
        console.error('save report review:', err);
        showToast('فشل التحديث: ' + (err.message || 'خطأ'), 'error');
    }
}

async function misarSetReportStatus(id, newStatus) {
    const fullUpdates = {
        status: newStatus,
        reviewed_by: appState.user ? appState.user.id : null,
        reviewed_at: new Date().toISOString()
    };
    try {
        let data = null, error = null;
        ({ data, error } = await supabaseClient
            .from('reports').update(fullUpdates).eq('id', id).select().maybeSingle());

        if (error && /column|schema cache|Could not find/i.test(error.message || '')) {
            ({ data, error } = await supabaseClient
                .from('reports').update({ status: newStatus }).eq('id', id).select().maybeSingle());
        }

        if (error) throw error;
        if (!data) throw new Error('تعذّر التحديث — صلاحيات RLS.');
        const idx = misarAllReportsCache.findIndex(r => r.id === id);
        if (idx >= 0) misarAllReportsCache[idx] = { ...misarAllReportsCache[idx], status: newStatus };
        const stLabel = MISAR_REPORT_STATUSES[newStatus]?.label || newStatus;
        showToast('الحالة: ' + stLabel, 'success');
        misarRenderReportsTable();
    } catch (err) {
        console.error('set report status:', err);
        showToast('فشل: ' + (err.message || 'خطأ'), 'error');
    }
}

// =====================================================================
// 8) تبويب "بلاغاتي" للعميل (يُستدعى من الملف الشخصي)
// =====================================================================
async function misarLoadMyReports() {
    const { data, error } = await supabaseClient
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
    if (error) { console.error('my reports:', error); return []; }
    return data || [];
}

function misarRenderMyReportsList(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    misarLoadMyReports().then(reports => {
        if (!reports.length) {
            container.innerHTML = '<p style="text-align:center; padding:20px; color:#888;">لا توجد بلاغات منك بعد</p>';
            return;
        }
        container.innerHTML = reports.map(r => {
            const st = MISAR_REPORT_STATUSES[r.status] || { label: r.status || '—', color: '#777' };
            const cat = misarReportCategoryLabel(r);
            return `<div style="background:#fff; border:1px solid #eee; border-radius:12px; padding:14px; margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                    <strong style="color:#1a237e;">#${r.report_no || r.id.slice(0, 8)}</strong>
                    <span style="background:${st.color}22; color:${st.color}; padding:3px 10px; border-radius:12px; font-weight:700; font-size:0.8rem;">${st.label}</span>
                </div>
                <div style="font-size:0.85rem; color:#444; margin-bottom:4px;">${escapeHTML(cat)}</div>
                <div style="font-size:0.88rem; color:#555;">${escapeHTML(misarReportDetailsText(r))}</div>
                ${r.admin_reply ? `<div style="margin-top:8px; background:#e8f5e9; padding:8px; border-radius:8px; font-size:0.85rem;"><strong>رد الإدارة:</strong> ${escapeHTML(r.admin_reply)}</div>` : ''}
                ${r.admin_action ? `<div style="margin-top:4px; font-size:0.85rem; color:#888;"><strong>الإجراء:</strong> ${escapeHTML(r.admin_action)}</div>` : ''}
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
                    <span style="font-size:0.75rem; color:#aaa;">${new Date(r.created_at).toLocaleString('ar-EG')}</span>
                    <button onclick="misarDeleteMyReport('${r.id}')"
                        style="background:#ffebee; color:#c62828; border:1px solid #ffcdd2; padding:5px 12px; border-radius:16px; font-weight:700; cursor:pointer; font-family:inherit; font-size:0.78rem;">
                        <i class="fas fa-trash"></i> حذف
                    </button>
                </div>
            </div>`;
        }).join('');
    });
}

// =====================================================================
// تصدير الدوال إلى window
// =====================================================================
window.misarOpenReportModal = misarOpenReportModal;
window.misarCloseReportModal = misarCloseReportModal;
window.misarReportImageChanged = misarReportImageChanged;
window.misarSubmitReport = misarSubmitReport;
window.misarReportProductButton = misarReportProductButton;
window.misarReportOrderButton = misarReportOrderButton;
window.misarReportAccountButton = misarReportAccountButton;
window.misarLoadReportsAdmin = misarLoadReportsAdmin;
window.misarFilterReportsList = misarFilterReportsList;
window.misarFilterReportsByStatus = misarFilterReportsByStatus;
window.misarViewReport = misarViewReport;
window.misarSaveReportReview = misarSaveReportReview;
window.misarSetReportStatus = misarSetReportStatus;
window.misarLoadMyReports = misarLoadMyReports;
window.misarRenderMyReportsList = misarRenderMyReportsList;

// =====================================================================
// 9) شاشة "بلاغاتي" للعميل — تعرض من قائمة الملف الشخصي
// =====================================================================
function misarShowMyReports() {
    // اشتراك realtime: أي حذف/تغيير من الإدارة يظهر فوراً للعميل في "بلاغاتي"
    if (!window._misarMyReportsChannel && supabaseClient) {
        try {
            window._misarMyReportsChannel = supabaseClient
                .channel('misar-my-reports')
                .on('postgres_changes',
                    { event: '*', schema: 'public', table: 'reports' },
                    () => {
                        // أعد التحميل فقط إن كانت الشاشة مفتوحة
                        const scr = document.getElementById('misarMyReportsScreen');
                        if (scr && scr.style.display !== 'none') {
                            misarRenderMyReportsList('misarMyReportsList');
                        }
                    })
                .subscribe();
        } catch (e) { console.warn('realtime reports:', e.message); }
    }

    let screen = document.getElementById('misarMyReportsScreen');
    if (!screen) {
        screen = document.createElement('div');
        screen.id = 'misarMyReportsScreen';
        screen.className = 'screen';
        screen.style.cssText = 'position:fixed; inset:0; z-index:9000; background:#fff; overflow-y:auto;';
        document.body.appendChild(screen);
    }
    screen.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px; padding:14px 16px; border-bottom:1px solid #eee; position:sticky; top:0; background:#fff;">
            <button onclick="misarHideMyReports()" style="border:none; background:none; font-size:1.2rem; cursor:pointer; color:#1a237e;"><i class="fas fa-arrow-right"></i></button>
            <h3 style="margin:0; color:#1a237e;"><i class="fas fa-flag" style="color:#e53935;"></i> بلاغاتي</h3>
            <button onclick="misarOpenReportModal('user', appState.user ? appState.user.id : null, 'حسابي')"
                style="margin-inline-start:auto; background:#e53935; color:#fff; border:none; padding:8px 16px; border-radius:20px; font-weight:700; cursor:pointer; font-family:inherit; font-size:0.85rem;">
                <i class="fas fa-plus"></i> بلاغ جديد
            </button>
        </div>
        <div id="misarMyReportsList" style="padding:16px; max-width:600px; margin:0 auto;"></div>
    `;
    screen.style.display = 'block';
    misarRenderMyReportsList('misarMyReportsList');
}

function misarHideMyReports() {
    const screen = document.getElementById('misarMyReportsScreen');
    if (screen) screen.style.display = 'none';
}
window.misarShowMyReports = misarShowMyReports;
window.misarHideMyReports = misarHideMyReports;

// إظهار/إخفاء عنصر "بلاغاتي" في قائمة الملف الشخصي حسب تسجيل الدخول
(function initMisarMyReportsMenuItem() {
    const tryShow = () => {
        const item = document.getElementById('misarMyReportsMenuItem');
        if (!item) return false;
        if (appState && appState.user) item.style.display = '';
        else item.style.display = 'none';
        return true;
    };
    if (!tryShow()) {
        document.addEventListener('DOMContentLoaded', () => { tryShow(); setInterval(tryShow, 3000); });
    } else {
        setInterval(tryShow, 3000);
    }
})();
