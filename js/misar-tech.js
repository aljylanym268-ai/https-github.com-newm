// ============================================================
// MISAR TECH — البرمجة والحلول الرقمية
// نموذج طلب المشروع + لوحة المؤسس + لوحة المدير العام
// الأمان: الفرض في RLS — الواجهة لا تقرر الصلاحية.
// ============================================================

// ---------- ثوابت ----------
const MISAR_TECH_STATUS_LABELS = {
    new: 'جديد',
    reviewing: 'قيد المراجعة',
    quoted: 'تم التسعير',
    in_progress: 'قيد التنفيذ',
    delivered: 'تم التسليم',
    cancelled: 'ملغي'
};
const MISAR_TECH_PROJECT_TYPES = {
    website: 'موقع إلكتروني',
    store: 'متجر أو منصة إلكترونية',
    mobile_app: 'تطبيق موبايل',
    business_system: 'نظام إدارة أعمال',
    ai_automation: 'ذكاء اصطناعي / أتمتة',
    other: 'أخرى'
};
const MISAR_TECH_SERVICES = [
    { icon: 'fas fa-globe', title: 'تصميم وتطوير المواقع الإلكترونية', desc: 'مواقع تعريفية، صفحات هبوط، بوابات خدمات' },
    { icon: 'fas fa-store', title: 'إنشاء المتاجر والمنصات الإلكترونية', desc: 'متاجر بمعالجة دفع وسلال وعملاء' },
    { icon: 'fas fa-mobile-alt', title: 'برمجة تطبيقات الموبايل', desc: 'أندرويد و iOS لتطبيق فكرتك' },
    { icon: 'fas fa-cogs', title: 'أنظمة إدارة الأعمال', desc: 'نقاط بيع، مخازن، فواتير، موارد بشرية' },
    { icon: 'fas fa-robot', title: 'حلول الذكاء الاصطناعي والأتمتة', desc: 'شات بوت، تحليل بيانات، أتمتة العمليات' }
];

// ---------- شاشة القسم ----------
function renderMisarTechServices() {
    const grid = document.getElementById('misarTechServices');
    if (!grid) return;
    grid.innerHTML = MISAR_TECH_SERVICES.map(s => `
        <div class="category-card" style="cursor:default;">
            <div class="category-icon"><i class="${s.icon}"></i></div>
            <div class="category-title">${s.title}</div>
            <div class="category-desc">${s.desc}</div>
        </div>`).join('');
}

function goBackFromMisarTech() {
    // عرض آخر شاشة سابقة (نفس منطق goBack العام)
    if (typeof goBack === 'function') { goBack(); return; }
    showScreen('homeScreen');
}

// تُستدعى عند فتح شاشة MISAR TECH من showScreen — إن لم يكن hook موجودًا فنسمع بالنقر مباشرة
function openMisarTechForm() {
    // تعبئة تاريخ اليوم كحد أدنى للموعد
    const dl = document.getElementById('mtDeadline');
    if (dl) dl.min = new Date().toISOString().split('T')[0];
    document.getElementById('misarTechFormModal').classList.add('active');
}

function closeMisarTechForm() {
    const m = document.getElementById('misarTechFormModal');
    if (m) m.classList.remove('active');
}

// ---------- نموذج الطلب ----------
let mtSubmitting = false;

function mtShowMsg(type, text) {
    const err = document.getElementById('mtFormError');
    const ok = document.getElementById('mtFormSuccess');
    if (err) { err.style.display = type === 'error' ? 'block' : 'none'; err.textContent = type === 'error' ? text : ''; }
    if (ok) { ok.style.display = type === 'success' ? 'block' : 'none'; ok.textContent = type === 'success' ? text : ''; }
}

function validateMisarTechForm() {
    const get = id => (document.getElementById(id)?.value || '').trim();
    const name = get('mtName'), contact = get('mtContact'), type = get('mtProjectType');
    const title = get('mtTitle'), brief = get('mtBrief'), budget = get('mtBudget'), deadline = get('mtDeadline');
    // حدود صارمة على أطوال الإدخالات (حماية من قاعدة بيانات تتعب أو تعطل)
    if (name.length > 80) return { ok: false, msg: 'الاسم طويل جدًا (80 حرفًا كحد أقصى)' };
    if (contact.length > 120) return { ok: false, msg: 'وسيلة التواصل طويلة جدًا' };
    if (title.length > 150) return { ok: false, msg: 'العنوان طويل جدًا' };
    if (brief.length > 5000) return { ok: false, msg: 'وصف الفكرة طويل جدًا (5000 حرف كحد أقصى)' };
    if ((budget || '').length > 100) return { ok: false, msg: 'الميزانية طويلة جدًا' };
    if ((get('mtNotes') || '').length > 1000) return { ok: false, msg: 'ملاحظات طويلة جدًا' };
    if (!name) return { ok: false, msg: 'الاسم مطلوب' };
    if (name.length < 3) return { ok: false, msg: 'الاسم قصير جدًا (3 أحرف على الأقل)' };
    if (!contact) return { ok: false, msg: 'وسيلة التواصل مطلوبة' };
    if (contact.length < 5) return { ok: false, msg: 'وسيلة التواصل قصيرة جدًا' };
    if (!type) return { ok: false, msg: 'اختر نوع المشروع' };
    if (!title) return { ok: false, msg: 'العنوان مطلوب' };
    if (title.length < 5) return { ok: false, msg: 'العنوان قصير جدًا (5 أحرف على الأقل)' };
    if (!brief) return { ok: false, msg: 'وصف الفكرة مطلوب' };
    if (brief.length < 20) return { ok: false, msg: 'وصف الفكرة قصير جدًا (20 حرفًا على الأقل)' };
    if (deadline && new Date(deadline) < new Date(new Date().toDateString())) return { ok: false, msg: 'الموعد المتوقع لا يمكن أن يكون بتاريخ ماضٍ' };
    return { ok: true, data: { name, contact, type, title, brief, budget: budget || null, deadline: deadline || null, notes: get('mtNotes') || null } };
}

async function submitMisarTechRequest() {
    if (mtSubmitting) return;               // منع الإرسال المتكرر بالضغط السريع
    const v = validateMisarTechForm();
    if (!v.ok) { mtShowMsg('error', v.msg); return; }

    // ===== إجبار تسجيل الدخول قبل إرسال الطلب =====
    // الزائر غير المسجل: نحفظ بياناته مؤقتًا ونوجهه لإنشاء حساب مباشرة،
    // وبعد إنشاء الحساب يكمل الإرسال تلقائيًا دون إعادة تعبئة النموذج.
    if (!appState.user) {
        try {
            sessionStorage.setItem('pendingMisarTechRequest', JSON.stringify(v.data));
        } catch (e) {}
        mtShowMsg('error', '');
        mtShowMsg('success', 'طلبك محفوظ مؤقتًا ✅ — يرجى إنشاء حساب لتأكيد إرسال الطلب. سيتم نقلك لشاشة التسجيل الآن...');
        showToast('يجب إنشاء حساب أولًا لإرسال طلب MISAR TECH', 'warning');
        setTimeout(() => {
            closeMisarTechForm();
            showScreen('registerScreen');
        }, 2200);
        return;
    }

    mtSubmitting = true;
    const btn = document.getElementById('mtSubmitBtn');
    const oldHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الإرسال...';
    try {
        const payload = {
            client_id: appState.user ? appState.user.id : null,
            client_name: v.data.name,
            client_contact: v.data.contact,
            project_type: v.data.type,
            project_title: v.data.title,
            project_brief: v.data.brief,
            budget: v.data.budget,
            deadline: v.data.deadline,
            notes: v.data.notes,
            status: 'new'
        };
        const { error } = await supabaseClient.from('misar_tech_requests').insert(payload);
        if (error) throw error;
        mtShowMsg('error', '');
        mtShowMsg('success', 'تم إرسال طلبك بنجاح! سيتم التواصل معك قريبًا.');
        ['mtName','mtContact','mtProjectType','mtTitle','mtBrief','mtBudget','mtDeadline','mtNotes'].forEach(id => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
    } catch (err) {
        mtShowMsg('error', 'فشل إرسال الطلب: ' + (err.message || 'خطأ غير معروف'));
    } finally {
        mtSubmitting = false;
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
}

// ---------- لوحة المؤسس + المدير العام ----------
let misarTechCache = [];

async function loadMisarTechRequests() {
    const { data, error } = await supabaseClient
        .from('misar_tech_requests')
        .select('*')
        .order('created_at', { ascending: false });
    if (error) { showToast('تعذر تحميل طلبات MISAR TECH: ' + error.message, 'error'); return; }
    misarTechCache = data || [];
    const ctx = document.querySelector('#generalManagerDashboardScreen.active') ? 'gm' : 'founder';
    renderMisarTechAdminTable(ctx);
}

function misarTechFilter(ctx) {
    const pre = ctx === 'gm' ? 'gmMt' : 'mt';
    const q = (document.getElementById(pre + 'SearchInput')?.value || '').toLowerCase().trim();
    const st = document.getElementById(pre + 'StatusFilter')?.value || '';
    const dt = document.getElementById(pre + 'DateFilter')?.value || '';
    return misarTechCache.filter(r => {
        if (q && !(`${r.client_name} ${r.project_title}`.toLowerCase().includes(q))) return false;
        if (st && r.status !== st) return false;
        if (dt && !(r.created_at || '').startsWith(dt)) return false;
        return true;
    });
}

function renderMisarTechAdminTable(ctx = 'founder') {
    const bodyId = ctx === 'gm' ? 'gmMisarTechAdminTableBody' : 'misarTechAdminTableBody';
    const tbody = document.getElementById(bodyId);
    if (!tbody) return;
    const rows = misarTechFilter(ctx);
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#666;">لا توجد طلبات مطابقة</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map(r => `
        <tr>
            <td>${escapeHTML(r.client_name || '')}</td>
            <td>${escapeHTML(MISAR_TECH_PROJECT_TYPES[r.project_type] || r.project_type || '')}</td>
            <td>${escapeHTML(r.project_title || '')}</td>
            <td><span class="mt-status mt-status-${r.status}">${MISAR_TECH_STATUS_LABELS[r.status] || r.status}</span>
                ${r.admin_notes ? `<i class="fas fa-sticky-note" title="ملاحظات إدارية" style="color:#f57c00;cursor:help;"></i>` : ''}
            </td>
            <td>${r.quoted_price ? escapeHTML(r.quoted_price) : '—'}</td>
            <td>${r.created_at ? new Date(r.created_at).toLocaleDateString('ar-EG') : ''}</td>
            <td>
                <button class="btn btn-outline btn-sm" onclick="openMisarTechDetails('${escapeHTML(r.id)}', '${escapeHTML(ctx)}')">التفاصيل</button>
                ${ctx === 'founder' && typeof misarIsFounder === 'function' && misarIsFounder()
                    ? `<button class="remove-btn btn-sm" onclick="deleteMisarTechRequest('${escapeHTML(r.id)}')" aria-label="حذف طلب ${escapeHTML(r.project_title || '')}"><i class="fas fa-trash-alt"></i> حذف</button>`
                    : ''}
            </td>
        </tr>`).join('');
}

async function deleteMisarTechRequest(id) {
    if (typeof misarIsFounder !== 'function' || !misarIsFounder()) {
        showToast('حذف طلبات MISAR TECH متاح للمؤسس فقط', 'error');
        return;
    }
    const request = misarTechCache.find(item => String(item.id) === String(id));
    if (!request) {
        showToast('الطلب غير موجود أو تم حذفه بالفعل', 'error');
        return;
    }
    if (!confirm(`سيتم حذف طلب «${request.project_title || 'بدون عنوان'}» نهائياً مع تفاصيله. هل تريد المتابعة؟`)) return;

    showLoading(true);
    try {
        const { data, error } = await supabaseClient
            .from('misar_tech_requests')
            .delete()
            .eq('id', id)
            .select('id')
            .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('لم يتم حذف الطلب. تحقق من صلاحية الحذف في قاعدة البيانات.');

        misarTechCache = misarTechCache.filter(item => String(item.id) !== String(id));
        renderMisarTechAdminTable('founder');
        showToast('تم حذف طلب المشروع نهائياً', 'success');
    } catch (err) {
        console.error('فشل حذف طلب MISAR TECH:', err);
        showToast('فشل حذف الطلب: ' + (err.message || 'خطأ غير معروف'), 'error');
    } finally {
        showLoading(false);
    }
}

// تفاصيل الطلب + تحديث الحالة/السعر/الملاحظات
function openMisarTechDetails(id, ctx = 'founder') {
    const r = misarTechCache.find(x => x.id === id);
    if (!r) { showToast('الطلب غير موجود', 'error'); return; }
    // المدير العام يعدّل فقط إذا كانت لديه صلاحية misar_tech.edit
    const canEdit = ctx === 'founder' ? true : (typeof misarGmCan === 'function' ? misarGmCan('misar_tech', 'edit') : false);
    const statusOpts = Object.entries(MISAR_TECH_STATUS_LABELS).map(([k, lbl]) =>
        `<option value="${k}" ${r.status === k ? 'selected' : ''}>${lbl}</option>`).join('');
    const modalHtml = `
    <div class="modal active" id="mtDetailsModal" onclick="if(event.target===this) closeMisarTechDetails()">
        <div class="modal-content" style="max-width:560px; width:94%; max-height:88vh; overflow-y:auto;">
            <h3 style="color:#1a237e; margin-bottom:12px;"><i class="fas fa-file-alt"></i> طلب: ${escapeHTML(r.project_title)}</h3>
            <table class="founder-table" style="margin-bottom:14px;">
                <tr><th>العميل</th><td>${escapeHTML(r.client_name)}</td></tr>
                <tr><th>وسيلة التواصل</th><td>${escapeHTML(r.client_contact)}</td></tr>
                <tr><th>نوع المشروع</th><td>${escapeHTML(MISAR_TECH_PROJECT_TYPES[r.project_type] || r.project_type || '')}</td></tr>
                <tr><th>العنوان</th><td>${escapeHTML(r.project_title)}</td></tr>
                <tr><th>الوصف</th><td style="white-space:pre-wrap;">${escapeHTML(r.project_brief)}</td></tr>
                <tr><th>الميزانية</th><td>${r.budget ? escapeHTML(r.budget) : '—'}</td></tr>
                <tr><th>الموعد المتوقع</th><td>${r.deadline ? escapeHTML(r.deadline) : '—'}</td></tr>
                <tr><th>ملاحظات العميل</th><td style="white-space:pre-wrap;">${r.notes ? escapeHTML(r.notes) : '—'}</td></tr>
                <tr><th>تاريخ الطلب</th><td>${r.created_at ? new Date(r.created_at).toLocaleString('ar-EG') : ''}</td></tr>
                <tr><th>آخر تحديث</th><td>${r.updated_at ? new Date(r.updated_at).toLocaleString('ar-EG') : ''}</td></tr>
            </table>
            ${canEdit ? `
            <div class="form-group">
                <label>حالة الطلب</label>
                <select id="mtDetStatus">${statusOpts}</select>
            </div>
            <div class="form-group">
                <label>السعر المقترح / المدة المتوقعة</label>
                <input type="text" id="mtDetPrice" value="${escapeHTML(r.quoted_price || '')}" maxlength="100" placeholder="مثال: 8000 ج.م — مدة 6 أسابيع">
            </div>
            <div class="form-group">
                <label>ملاحظات إدارية</label>
                <textarea id="mtDetNotes" rows="3" maxlength="1000">${escapeHTML(r.admin_notes || '')}</textarea>
            </div>
            <button class="btn btn-primary" style="width:100%;" onclick="saveMisarTechAdmin('${r.id}', '${ctx}')">
                <i class="fas fa-save"></i> حفظ التحديثات
                ${ctx === 'gm' ? ' <small style="opacity:.7;">(بصلاحية المدير العام)</small>' : ''}
            </button>` : `
            <p style="text-align:center; color:#777; padding:8px;">لديك صلاحية عرض فقط — التعديل يتم من إعدادات صلاحيات المدير العام (يُمنح من المؤسس).</p>`}
        </div>
    </div>`;
    const wrap = document.createElement('div');
    wrap.innerHTML = modalHtml;
    document.body.appendChild(wrap.firstElementChild);
}

function closeMisarTechDetails() {
    const m = document.getElementById('mtDetailsModal');
    if (m) m.remove();
}

async function saveMisarTechAdmin(id, ctx) {
    const status = document.getElementById('mtDetStatus').value;
    const price = document.getElementById('mtDetPrice').value.trim();
    const notes = document.getElementById('mtDetNotes').value.trim();
    try {
        const patch = {
            status,
            quoted_price: price || null,
            admin_notes: notes || null,
            updated_by: appState.user ? appState.user.id : null
        };
        const { error } = await supabaseClient.from('misar_tech_requests').update(patch).eq('id', id);
        if (error) throw error;
        // سجل النشاط (إن وُجد)
        if (typeof logActivity === 'function' && appState.user) {
            await logActivity(appState.user.id, 'misar_tech_request_updated', {
                section: 'misar_tech', request_id: id, status, price: price || null, context: ctx
            });
        }
        closeMisarTechDetails();
        showToast('تم تحديث الطلب', 'success');
        await loadMisarTechRequests();
    } catch (err) {
        showToast('فشل تحديث الطلب: ' + (err.message || ''), 'error');
    }
}

// إرسال الطلب المحفوظ مؤقتًا (بعد إنشاء الحساب / تسجيل الدخول) تلقائيًا
async function submitPendingMisarTechRequest() {
    let pending = null;
    try { pending = JSON.parse(sessionStorage.getItem('pendingMisarTechRequest') || 'null'); } catch (e) {}
    if (!pending || !appState.user) return;
    try {
        const payload = {
            client_id: appState.user.id,
            client_name: pending.name,
            client_contact: pending.contact,
            project_type: pending.type,
            project_title: pending.title,
            project_brief: pending.brief,
            budget: pending.budget,
            deadline: pending.deadline,
            notes: pending.notes,
            status: 'new'
        };
        const { error } = await supabaseClient.from('misar_tech_requests').insert(payload);
        sessionStorage.removeItem('pendingMisarTechRequest');
        if (!error) showToast('تم إرسال طلب MISAR TECH المحفوظ بنجاح! سيتم التواصل معك قريبًا.', 'success');
    } catch (err) {
        console.warn('تعذر إرسال طلب MISAR TECH المحفوظ:', err);
    }
}

// ============================================================
// MISAR AI — مساعد صياغة الطلبات الذكي (داخل نموذج MISAR TECH)
// يعمل عبر Edge Function فقط (OpenAI/Gemini من السيرفر) — لا مفاتيح في الواجهة
// المبدأ: العميل يكتب فكرته بالعامية، والذكاء الاصطناعي يعبّي حقول النموذج
// الرسمية (العنوان/الوصف/النوع/الملاحظات) — والعميل يراجع ويعدل قبل الإرسال.
// ============================================================

const MISAR_AI_ASSISTANT_PROMPT = `أنت "MISAR AI — مساعد صياغة الطلبات" داخل قسم MISAR TECH لمنصة MISAR SYSTEMS.
مهمتك: العميل يكتب احتياجه بلغته العادية (قد تكون عامية أو شرح غير مرتب)، وأنت تعيد صياغته في شكل طلب مشروع احترافي ومنظم — دون إضافة أي شيء لم يذكره العميل.

قواعد صارمة:
1. لا تخترع أي متطلبات أو مميزات أو تقنيات أو أرقام لم يذكرها العميل.
2. إن كان الشرح ناقصًا، اكتب ما هو ناقص في حقل "missing_info" كأسئلة توضيحية للعميل — ولا تخمّن الإجابة.
3. صياغتك بالعربية الفصحى الواضحة، منظمة واحترافية.
4. أعد النتيجة حصراً بصيغة JSON صالح بدون أي نص قبله أو بعده، بهذا الشكل:
{"project_type":"website|store|mobile_app|business_system|ai_automation|other","title":"...","brief":"...","notes":"...","missing_info":["...","..."]}
5. الحقول:
   - project_type: نوع المشروع الأقرب من القائمة أعلاه حسب كلام العميل فقط (افتراضي "other").
   - title: عنوان مختصر للمشروع (لا يزيد عن 12 كلمة).
   - brief: وصف المشروع الكامل — الهدف + المميزات والوظائف المطلوبة + المتطلبات التقنية إن ذكرها العميل، كل شيء من كلامه فقط، بصياغة منظمة.
   - notes: أي معلومات ناقصة تحتاج توضيحًا من العميل (اكتبها كأسئلة واضحة) — أو نص فارغ إن لم يكن هناك شيء ناقص.
6. إن كان كلام العميل لا يفهم منه شيء على الإطلاق، اجعل الحقول فارغة وضع سؤالك في notes.
7. لا تكتب أي شيء خارج JSON.`;

function clearMisarAiAssistantInput() {
    const el = document.getElementById('mtAiRawInput');
    if (el) el.value = '';
    misarAiShowMsg('', '');
}
function misarAiShowMsg(type, text) {
    const err = document.getElementById('mtAiAssistantError');
    if (!err) return;
    err.style.display = text ? 'block' : 'none';
    err.textContent = text || '';
    err.style.color = type === 'error' ? '#c62828' : '#1a237e';
    err.style.padding = text ? '8px 0' : '0';
}
function misarAiSetBusy(busy) {
    const status = document.getElementById('mtAiAssistantStatus');
    const btn = document.getElementById('mtAiLearnBtn');
    if (status) status.style.display = busy ? 'block' : 'none';
    if (btn) { btn.disabled = busy; btn.style.opacity = busy ? '0.6' : '1'; }
}

// استدعاء Edge Function بوضع "صياغة الطلبات"
async function misarAiAssistantCall(rawText) {
    const sessionResult = await supabaseClient.auth.getSession();
    const session = sessionResult?.data?.session;
    const headers = { 'Content-Type': 'application/json' };
    if (session?.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
    const res = await fetch(MISAR_AI_CONFIG.edgeFunctionUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            mode: 'request-assistant',
            messages: [
                { role: 'system', content: MISAR_AI_ASSISTANT_PROMPT },
                { role: 'user', content: rawText }
            ]
        })
    });
    if (!res.ok) {
        let detail = '';
        try { detail = (await res.json())?.error || ''; } catch (e) {}
        throw new Error('HTTP ' + res.status + (detail ? ' — ' + detail : ''));
    }
    const data = await res.json();
    return data.reply || null;
}

// استخراج JSON من رد النموذج (مع تحمّل محاصر بـ ```json أو نص زائد)
function parseMisarAiAssistantReply(reply) {
    if (!reply) return null;
    let text = String(reply).trim();
    text = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { return null; }
}

let misarAiBusy = false;

async function misarAiRewriteRequest(isRetry = false) {
    if (misarAiBusy) return;
    const rawEl = document.getElementById('mtAiRawInput');
    let raw = (rawEl?.value || '').trim();
    // في حالة إعادة الصياغة: استخدم آخر نص خام محفوظ إن كان الحقل فارغًا
    if (!raw && isRetry) raw = sessionStorage.getItem('misarAiLastRaw') || '';
    if (raw) sessionStorage.setItem('misarAiLastRaw', raw);
    if (raw.length < 5) { misarAiShowMsg('error', 'اكتب فكرتك أولاً (5 أحرف على الأقل) قبل الضغط على «علّمه بالذكاء الاصطناعي»'); return; }

    misarAiShowMsg('', '');
    misarAiBusy = true;
    misarAiSetBusy(true);
    try {
        const reply = await misarAiAssistantCall(raw);
        const parsed = parseMisarAiAssistantReply(reply);
        if (!parsed || (!parsed.title && !parsed.brief)) {
            throw new Error('تعذر تحليل رد الذكاء الاصطناعي، حاول مرة أخرى أو أكمل الحقول يدويًا.');
        }
        applyMisarAiResult(parsed, raw);
    } catch (e) {
        console.warn('MISAR AI assistant:', e);
        misarAiShowMsg('error', 'تعذر صياغة الطلب حالياً: ' + (e.message || 'خطأ غير معروف'));
    } finally {
        misarAiBusy = false;
        misarAiSetBusy(false);
    }
}

// تعبئة حقول النموذج الرسمية بنتيجة الذكاء الاصطناعي — العميل يراجع ويعدل بعد ذلك
function applyMisarAiResult(parsed, rawText) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
    set('mtTitle', parsed.title || '');
    set('mtBrief', parsed.brief || '');
    const type = MISAR_TECH_PROJECT_TYPES[parsed.project_type] ? parsed.project_type : 'other';
    const sel = document.getElementById('mtProjectType');
    if (sel) sel.value = type;
    const notesParts = [];
    const missing = Array.isArray(parsed.missing_info) ? parsed.missing_info.filter(x => x && String(x).trim()).map(x => '- ' + String(x).trim()).join('\n') : (parsed.missing_info || '');
    if (missing) notesParts.push('معلومات تحتاج توضيحًا:\n' + missing);
    if (parsed.notes) notesParts.push(parsed.notes);
    if (rawText) notesParts.push('النص الأصلي للعميل:\n' + rawText);
    set('mtNotes', notesParts.join('\n\n'));
    misarAiShowMsg('success', 'تم صياغة طلبك ✅ — راجع الحقول أدناه وعدّل ما تشاء قبل الإرسال.');
    // تمرير العميل إلى حقول النموذج لمراجعتها
    const titleEl = document.getElementById('mtTitle');
    if (titleEl) { titleEl.focus(); titleEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}

// ---------- تصدير للنطاق العام ----------
window.renderMisarTechServices = renderMisarTechServices;
window.openMisarTechForm = openMisarTechForm;
window.closeMisarTechForm = closeMisarTechForm;
window.submitMisarTechRequest = submitMisarTechRequest;
window.loadMisarTechRequests = loadMisarTechRequests;
window.renderMisarTechAdminTable = renderMisarTechAdminTable;
window.deleteMisarTechRequest = deleteMisarTechRequest;
window.openMisarTechDetails = openMisarTechDetails;
window.closeMisarTechDetails = closeMisarTechDetails;
window.saveMisarTechAdmin = saveMisarTechAdmin;
window.goBackFromMisarTech = goBackFromMisarTech;
window.submitPendingMisarTechRequest = submitPendingMisarTechRequest;
window.clearMisarAiAssistantInput = clearMisarAiAssistantInput;
window.misarAiRewriteRequest = misarAiRewriteRequest;
