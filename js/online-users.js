// ============================================================
// نظام تتبع المتصلين أون لاين + عدّاد الزوار
// يعتمد على Supabase Realtime Presence (بدون جداول إضافية)
// ============================================================

const PRESENCE_CHANNEL = 'site-online-users';
let presenceChannel = null;
let presenceChannelKey = null;
// إتاحته عالمياً لاستخدامه من admin-dashboard.js
Object.defineProperty(window, 'presenceChannel', {
    get: () => presenceChannel
});

// ---------- 1) تتبع الزائر الحالي (Presence) ----------
function buildPresenceIdentity() {
    const isAuthed = !!(appState.user && appState.user.id);
    const ud = appState.userData || {};
    const guestId = 'guest_' + getVisitorId();
    return {
        id: isAuthed ? appState.user.id : guestId,
        name: isAuthed
            ? (ud.name || ud.full_name || appState.user.user_metadata?.full_name || appState.user.email || 'مستخدم')
            : 'زائر',
        type: isAuthed ? (ud.account_type || 'client') : 'guest',
        center: isAuthed ? String(ud.center || '').trim() : '',
        governorate: isAuthed ? String(ud.governorate || '').trim() : '',
        phone: isAuthed ? String(ud.phone || appState.user.user_metadata?.phone || '').trim() : '',
        page: location.pathname.split('/').pop() || 'index.html',
        since: Date.now()
    };
}

function initOnlineTracking() {
    if (!window.supabaseClient) return;

    // قناة واحدة فقط لكل صفحة (منع التكرار إذا أُعيد النداء بعد تسجيل الدخول)
    if (presenceChannel) {
        try { presenceChannel.track(buildPresenceIdentity()); } catch (e) { /* تجاهل */ }
        return;
    }

    const initialIdentity = buildPresenceIdentity();
    presenceChannelKey = initialIdentity.id;
    presenceChannel = supabaseClient.channel(PRESENCE_CHANNEL, {
        config: { presence: { key: presenceChannelKey } }
    });

    presenceChannel
        .on('presence', { event: 'sync' }, () => renderOnlineUsers(presenceChannel.presenceState()))
        .on('presence', { event: 'join' }, () => updateOnlineBadge())
        .on('presence', { event: 'leave' }, () => updateOnlineBadge())
        .subscribe(async (status) => {
            if (status === 'SUBSCRIBED') {
                await presenceChannel.track(buildPresenceIdentity());
            }
        });

    window.addEventListener('beforeunload', () => {
        if (presenceChannel) presenceChannel.untrack();
    });
}

// نُحدّث بيانات الاتصال بعد تحميل بيانات المستخدم (مركز/هاتف) بعد تسجيل الدخول
function refreshOnlineTrackingIdentity() {
    if (!window.supabaseClient) return;
    const identity = buildPresenceIdentity();
    // لو المستخدم دخل/خرج بعد إنشاء القناة، مفتاح القناة لازم يتغيّر — نعيد إنشاءها
    if (presenceChannel && presenceChannelKey && presenceChannelKey !== identity.id) {
        try { presenceChannel.untrack(); } catch (e) { /* تجاهل */ }
        try { supabaseClient.removeChannel(presenceChannel); } catch (e) { /* تجاهل */ }
        presenceChannel = null;
        presenceChannelKey = null;
        initOnlineTracking();
        return;
    }
    if (!presenceChannel) { initOnlineTracking(); return; }
    try {
        if (presenceChannel.track) presenceChannel.track(identity);
    } catch (e) { /* تجاهل */ }
    updateOnlineBadge();
}

// معرّف زائر ثابت لكل متصفح (للضيوف)
function getVisitorId() {
    let vid = localStorage.getItem('misar_visitor_id');
    if (!vid) {
        vid = crypto.randomUUID ? crypto.randomUUID() : 'v' + Math.random().toString(36).slice(2) + Date.now();
        localStorage.setItem('misar_visitor_id', vid);
    }
    return vid;
}

// ---------- 2) عرض المتصلين في لوحة المؤسس ----------
function renderOnlineUsers(presenceState) {
    const users = Object.values(presenceState).flat();

    const onlineCountEl = document.getElementById('onlineUsersCount');
    const guestsCountEl = document.getElementById('onlineGuestsCount');
    const membersCountEl = document.getElementById('onlineMembersCount');
    if (onlineCountEl) onlineCountEl.textContent = users.length;
    if (guestsCountEl) guestsCountEl.textContent = users.filter(u => u.type === 'guest').length;
    if (membersCountEl) membersCountEl.textContent = users.filter(u => u.type !== 'guest').length;

    const tbody = document.getElementById('onlineUsersTableBody');
    if (tbody) {
        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">لا يوجد مستخدمون متصلون حالياً</td></tr>';
        } else {
            const esc = (v) => (typeof escapeHTML === 'function' ? escapeHTML(String(v ?? '')) : String(v ?? ''));
            tbody.innerHTML = users.map(u => {
                const typeLabel = u.type === 'guest' ? '<span class="online-badge guest">ضيف</span>' :
                    u.type === 'founder' ? '<span class="online-badge founder">مؤسس</span>' :
                        u.type === 'seller' ? '<span class="online-badge seller">بائع</span>' :
                            u.type === 'delivery' ? '<span class="online-badge delivery">مندوب</span>' :
                                u.type === 'general_manager' ? '<span class="online-badge gm">مدير عام</span>' :
                                    '<span class="online-badge client">عميل</span>';
                const mins = Math.floor((Date.now() - u.since) / 60000);
                const dur = mins < 1 ? 'الآن' : mins < 60 ? `${mins} دقيقة` : `${Math.floor(mins / 60)} ساعة`;
                const loc = [u.governorate, u.center].filter(Boolean).join(' - ') || '-';
                return `<tr>
                    <td>${esc(u.name || 'زائر')}</td>
                    <td>${typeLabel}</td>
                    <td>${esc(loc)}</td>
                    <td dir="ltr">${esc(u.phone || '-')}</td>
                    <td>${esc(u.page || '-')}</td>
                    <td>${dur}</td>
                </tr>`;
            }).join('');
        }
    }
}

function updateOnlineBadge() {
    if (!presenceChannel) return;
    renderOnlineUsers(presenceChannel.presenceState());
}

// ---------- 3) عدّاد الزوار (app_settings عبر دالة misar-visit-counter) ----------
// ملاحظة: RLS في قاعدة البيانات تمنع الزوار (anon) من الكتابة في app_settings
// (fix_security_critical_rls.sql) — لذلك التسجيل والتصفير يمرّان عبر Edge Function
// بمفتاح service role. القراءة تظل مباشرة (مسموحة للجميع).

function visitsFunctionUrl() {
    return `${SUPABASE_URL}/functions/v1/misar-visit-counter`;
}

async function callVisitCounter(action, extraHeaders, bodyExtra) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
    if (session && session.access_token) headers['Authorization'] = 'Bearer ' + session.access_token;
    const body = Object.assign({ action }, bodyExtra || {});
    if (action === 'visit') {
        const id = buildPresenceIdentity();
        body.who = { name: id.name, type: id.type, phone: id.phone, governorate: id.governorate, center: id.center, page: id.page };
    }
    const res = await fetch(visitsFunctionUrl(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
    });
    let payload = {};
    try { payload = await res.json(); } catch (e) { payload = {}; }
    if (!res.ok) throw new Error(payload.error || ('HTTP ' + res.status));
    return payload;
}

async function trackSiteVisit() {
    try {
        if (sessionStorage.getItem('misar_counted')) return;
        sessionStorage.setItem('misar_counted', '1');
        await callVisitCounter('visit');
        await loadVisitsCounters();
    } catch (err) {
        console.warn('تعذر تسجيل الزيارة:', err.message);
    }
}

async function loadTotalVisits() {
    await loadVisitsCounters();
}

// ---------- 4) عدّاد زيارات اليوم ----------
function todayKey() {
    // بتوقيت مصر (UTC+2) — يطابق misar-visit-counter
    try {
        return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    } catch (e) {
        return new Date().toISOString().slice(0, 10);
    }
}

// إرسال الزيارة (كانت قديماً trackDailyVisit — نُبقي الاسم للتوافق مع index.html)
async function trackDailyVisit() {
    await trackSiteVisit();
}

function parseDailyVisits(value) {
    try {
        const info = typeof value === 'string' ? JSON.parse(value || '{}') : (value || {});
        return {
            date: String(info.date || ''),
            count: Math.max(0, Number(info.count) || 0)
        };
    } catch (e) {
        return { date: '', count: 0 };
    }
}

// تحميل العدّادات (الإجمالي + اليومي) وتحديثها في الواجهة
async function loadVisitsCounters() {
    try {
        const { data } = await supabaseClient
            .from('app_settings')
            .select('setting_key, setting_value')
            .in('setting_key', ['total_visits', 'daily_visits']);

        let total = 0, daily = 0;
        (data || []).forEach(row => {
            if (row.setting_key === 'total_visits') total = Math.max(0, Number(row.setting_value) || 0);
            if (row.setting_key === 'daily_visits') {
                const info = parseDailyVisits(row.setting_value);
                daily = info.date === todayKey() ? info.count : 0;
            }
        });

        ['totalVisitsCount', 'totalVisitsCount2'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = total;
        });
        const dailyEl = document.getElementById('dailyVisitsCount');
        if (dailyEl) dailyEl.textContent = daily;
    } catch (err) { /* تجاهل */ }
}

// زر التحديث اللحظي
function refreshOnlineVisits() {
    loadVisitsCounters();
    updateOnlineBadge();
}

// زر حذف / تصفير العدّادات
async function resetVisitsCounters() {
    if (!confirm('هل تريد فعلاً تصفير عدّادات الزيارات (الإجمالي + اليومي)؟')) return;
    try {
        await callVisitCounter('reset');
        await loadVisitsCounters();
        alert('تم تصفير العدّادات بنجاح');
    } catch (err) {
        console.error('خطأ في تصفير العدّادات:', err);
        alert('تعذر تصفير العدّادات: ' + err.message);
    }
}

// ---------- 4.5) إحصائيات الزيارات الكاملة (تفاصيل كل زيارة) ----------
async function loadVisitDetails() {
    if (!window.supabaseClient) return;
    const tbody = document.getElementById('visitDetailsTableBody');
    const summaryEl = document.getElementById('visitDetailsSummary');
    if (!tbody) return;
    try {
        const { data, error } = await supabaseClient
            .from('visit_details')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(500);
        if (error) throw error;
        const rows = data || [];

        // ملخص: مين فتح وكام مرة
        const byVisitor = {};
        rows.forEach(r => {
            const key = r.phone || r.user_id || r.ip_address || r.name || 'غير معروف';
            if (!byVisitor[key]) byVisitor[key] = { name: r.name || 'زائر', type: r.account_type || 'guest', phone: r.phone || '', loc: [r.governorate, r.center].filter(Boolean).join(' - '), count: 0, last: r.created_at, pages: {} };
            byVisitor[key].count++;
            byVisitor[key].pages[r.page || '-'] = (byVisitor[key].pages[r.page || '-'] || 0) + 1;
            if (new Date(r.created_at) > new Date(byVisitor[key].last)) byVisitor[key].last = r.created_at;
        });

        if (summaryEl) {
            const visitors = Object.values(byVisitor).sort((a, b) => b.count - a.count);
            summaryEl.innerHTML = visitors.length === 0
                ? '<tr><td colspan="5" style="text-align:center;">لا توجد بيانات بعد</td></tr>'
                : visitors.map(v => `<tr>
                    <td>${esc2(v.name)}</td>
                    <td>${esc2(accountTypeLabel(v.type))}</td>
                    <td dir="ltr">${esc2(v.phone || '-')}</td>
                    <td>${esc2(v.loc || '-')}</td>
                    <td><b style="color:#1565c0;">${v.count}</b> مرة</td>
                    <td>${esc2(Object.entries(v.pages).map(([p, c]) => `${p} (${c})`).join('، '))}</td>
                </tr>`).join('');
        }

        if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">لا توجد زيارات مسجلة بعد</td></tr>';
        } else {
            tbody.innerHTML = rows.map(r => {
                const d = new Date(r.created_at);
                const dt = d.toLocaleString('ar-EG', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                return `<tr>
                    <td>${esc2(r.name || 'زائر')}</td>
                    <td>${esc2(accountTypeLabel(r.account_type))}</td>
                    <td dir="ltr">${esc2(r.phone || '-')}</td>
                    <td>${esc2([r.governorate, r.center].filter(Boolean).join(' - ') || '-')}</td>
                    <td>${esc2(r.page || '-')}</td>
                    <td>${esc2(r.device || '-')}</td>
                    <td dir="ltr">${esc2(r.ip_address || '-')}</td>
                    <td>${dt}</td>
                </tr>`;
            }).join('');
        }
    } catch (err) {
        console.error('خطأ في تحميل تفاصيل الزيارات:', err);
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#c62828;">تعذر التحميل: ${esc2(err.message)}</td></tr>`;
    }
}

function esc2(v) { return typeof escapeHTML === 'function' ? escapeHTML(String(v ?? '')) : String(v ?? ''); }
function accountTypeLabel(t) {
    return t === 'guest' ? 'ضيف' : t === 'founder' ? 'مؤسس' : t === 'seller' ? 'بائع' :
        t === 'delivery' ? 'مندوب' : t === 'general_manager' ? 'مدير عام' : t === 'admin' ? 'مدير' : 'عميل';
}

async function clearVisitDetails() {
    if (!confirm('هل تريد فعلاً مسح كل تفاصيل الزيارات؟ لا يمكن الرجوع.')) return;
    try {
        await callVisitCounter('clear_details');
        await loadVisitDetails();
        alert('تم مسح كل التفاصيل بنجاح');
    } catch (err) {
        console.error('خطأ في مسح التفاصيل:', err);
        alert('تعذر المسح: ' + err.message);
    }
}

// ---------- 5) تهيئة لوحة المؤسس (تحديث لحظي) ----------
function initFounderOnlineTab() {
    if (!appState.user || appState.userData?.account_type !== 'founder') return;
    loadVisitsCounters();
    if (window.__onlineTimer) clearInterval(window.__onlineTimer);
    if (window.__visitsTimer) clearInterval(window.__visitsTimer);
    window.__onlineTimer = setInterval(updateOnlineBadge, 60000);
    // تحديث لحظي للعدّادات + قائمة المتصلين كل 10 ثوانٍ
    window.__visitsTimer = setInterval(() => {
        loadVisitsCounters();
        updateOnlineBadge();
    }, 10000);
    // تحميل تفاصيل الزيارات عند فتح التبويب
    if (typeof loadVisitDetails === 'function') loadVisitDetails();
    if (window.__visitDetailsTimer) clearInterval(window.__visitDetailsTimer);
    window.__visitDetailsTimer = setInterval(loadVisitDetails, 30000);
}

window.initOnlineTracking = initOnlineTracking;
window.refreshOnlineTrackingIdentity = refreshOnlineTrackingIdentity;
window.initFounderOnlineTab = initFounderOnlineTab;
window.loadTotalVisits = loadTotalVisits;
window.loadVisitsCounters = loadVisitsCounters;
window.refreshOnlineVisits = refreshOnlineVisits;
window.resetVisitsCounters = resetVisitsCounters;
window.trackDailyVisit = trackDailyVisit;
window.loadVisitDetails = loadVisitDetails;
window.clearVisitDetails = clearVisitDetails;
