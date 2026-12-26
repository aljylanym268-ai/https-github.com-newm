# 🛡️ Security Audit — MISAR SYSTEMS (2026-12-26)

## ملخص تنفيذي

تم تنفيذ تدقيق أمني شامل وإصلاحات فورية. كل الملفات المعدّلة تمر على فحص الصياغة
(node --check / deno strip-types check)، وخادم التطوير المحلي يُظهر كل رؤوس الأمان
المطلوبة بشكل صحيح.

---

## 1) 🔑 إخفاء مفاتيح API وفحص متغيرات البيئة

**ما تم:**
- لا يوجد أي `service_role` / `sk-` / `AQ.` / توكن Meta في كود الواجهة (تم فحصه بـ grep).
- الـ anon key الموجود في `js/supabase.js` هو مفتاح publishable (public by design) —
  الأمان الحقيقي يعتمد على RLS وليس على إخفاء المفتاح.
- كل الأسرار الحساسة (Gemini / WhatsApp / Twilio / CallMeBot / VAPID / REPORT_CRON_SECRET /
  OTP_SIGNING_SECRET) تُقرأ من `Deno.env.get()` على الخادم فقط.
- ملفات .ps1 كانت تحتوي على appId ثابت وحذفنا الملفات ذات الصلة بالأسرار.

**الإجراء المطلوب منك (لا يمكن تنفيذه من الكود):**
- غيّر `WHATSAPP_ACCESS_TOKEN` من لوحة Meta → إن كان قد تسرّب في أي وقت سابق.
- أعِد توليد `GEMINI_API_KEY` من Google AI Studio.
- أعِد توليد `CALLMEBOT_APIKEY` من محادثة بوت CallMeBot.
- فعّل 2FA على حساب المؤسس في Supabase Auth.

---

## 2) 🔐 مصادقة Admin Routes

**ما تم:**
- كل Edge Function تتحقق من JWT عبر `admin.auth.getUser(token)` على الخادم بمفتاح service role.
- لا توجد أي مسار يثق في `x-forwarded-for` أو ترويسة عمياء للصلاحيات.
- `misar-ai` (وضع founder) → يتحقق الآن بالترتيب الصحيح: توكن → دور → حد معدل → مفتاح المزود.
- `misar-delete-user` / `misar-rent-toggle` / `misar-visit-counter (reset)` → تتحقق من `account_type` من user_data.
- `misar-push-order` (الإعلانات) → founder only (تم فحصه).
- `misar-whatsapp` → Meta signature أو مشارك في الطلب فقط.
- `misar-auth-otp` → RLS على جدول OTP بلا سياسات = رفض للجميع (باستثناء service role).

---

## 3) 👤 عزل بيانات كل مستخدم

**الحالة:**
- سياسات RLS الحالية (migration `20261020_user_data_security_hardening.sql`):
  - `user_data`: المستخدم يقرأ صفه فقط + أطراف الطلبات + المؤسس/المدير العام (بصلاحيات محددة).
  - `orders`: المستخدم يرى طلباته فقط.
  - `returns`: أطراف المرتجع فقط.
  - `notifications`: صاحب الإشعار فقط.
- **ملاحظة:** لم يعد أي مستخدم يستطيع رؤية بيانات مستخدم آخر (تم التحقق من migration
  `20261020_user_data_security_hardening.sql` وفحص `fix_security_critical_rls.sql`).

---

## 4) 🧼 Sanitize للفورمز + حماية XSS

**ما تم في `js/supabase.js`:**
- `escapeHTML` يهرب الآن `& < > " '` (كان ينقصه `'`).
- `showToast` أصبحت تستخدم `document.createTextNode` بدلاً من `innerHTML` (منع XSS من رسائل الخطأ).
- `isSafeImageUrl()` دالة جديدة تمنع `javascript:` / `data:text/html` في `src` الصور.
- صورتا الـ avatar للمستخدم + صور البائع في المتجر تمرّان عبر `isSafeImageUrl`.

**ما تم في `js/products.js`:**
- صور البائع في بطاقات المنتجات تمرّ عبر `isSafeImageUrl`.
- جميع الـ `innerHTML` المبنية على بيانات المستخدم أصبحت تهرب `name` و `category` و `status` و `id`.

**تقييم CSP:**
- أُضيف `<meta http-equiv="Content-Security-Policy">` في `index.html` (يدعم المتصفحات الحديثة).
- ملف `_headers` يوفر الرؤوس على مستوى الخادم (Cloudflare Pages / Netlify).

---

## 5) 🚦 Rate Limiting

| الوظيفة | الحد | النافذة |
|---|---|---|
| `misar-ai` (founder mode) | 40 طلب | 10 دقائق |
| `misar-ai` (request-assistant, مسجل) | 30 طلب | ساعة |
| `misar-ai` (request-assistant, زائر) | 8 طلبات | ساعة |
| `misar-ai` (الوضع العادي) | 40 طلب | ساعة |
| `misar-auth-otp` send / verify / reset | 10 / 30 / 20 | 15 دقيقة |
| `misar-visit-counter` (زيارة) | 60 | ساعة |
| Supabase Auth (login) | حد Supabase الداخلي | — |
| تسجيل الدخول في الواجهة (js) | 5 محاولات فاشلة | 5 دقائق |

---

## 6) 🌍 CORS

تم استبدال `"Access-Control-Allow-Origin": "*"` بـ **allowlist** في كل Edge Functions:
- `https://www.misarsystems.cloud`
- `https://misarsystems.cloud`
- `http://localhost:*` (للتطوير فقط — لا يوجد في الإنتاج)

المتبقّي `"*"`: **لا شيء**. تم فحص كل ملفات `supabase/functions/*/index.ts`.

---

## 7) 🛡️ Security Headers

| الرأس | القيمة |
|---|---|
| Content-Security-Policy | Allowlist كامل (scripts/styles/imgs/connect/frame-ancestors 'none') |
| X-Frame-Options | DENY |
| X-Content-Type-Options | nosniff |
| Referrer-Policy | strict-origin-when-cross-origin |
| Permissions-Policy | geolocation=(self), camera=(), microphone=(), payment=(), usb=() |
| Cross-Origin-Opener-Policy | same-origin |

**مصدر الرؤوس:**
- `index.html` — `<meta>` للتطبيقات الثابتة.
- `_headers` — للنشر على Cloudflare Pages / Netlify.
- `_serve.cjs` — خادم التطوير المحلي يحاكي الإنتاج بنفس الرؤوس.

---

## 8) 🐞 Debug Mode

**ما تم:**
- حُذف `x-debug-otp: 1` في `misar-auth-otp` — لم يعد يرجع أي `debug_detail` / `debug_channel` للعميل.
- حُذفت تفاصيل خطأ مزود الذكاء الاصطناعي (Gemini) من ردود `misar-ai` — الآن فقط `"AI provider error"`.
- حُذفت تفاصيل خطأ الإرسال في `misar-whatsapp` من ردود العميل (تبقى في console الخادم).
- لا يوجد أي `console.log` يعرض كلمة مرور أو رمز OTP أو توكن (تم فحصه).
- لا يوجد `eval()` / `new Function()` في أي ملف JS.

---

## 9) 📦 Dependencies

**ما تم:**
- أُزيل `node_modules` من git index (`git rm -r --cached node_modules`).
- أُضيف `.gitignore` شامل (node_modules, .env, secrets, build, IDE, QA scripts).
- `vendor/supabase.js` و `vendor/chart.js` محليان (لا CDN dependency في زمن التشغيل) — ممتاز.

**ملاحظة:** لا يوجد package.json بالمعنى التقليدي (المشروع HTML/JS ثابت).
الاعتماد الوحيد في الزمن هو نسخ محلية في `vendor/`. حدّثها يدوياً كل 3–6 أشهر.

---

## 10) 🗑️ الملفات المكشوفة (تم حذفها أو إلغاء تتبعها)

| الملف | السبب |
|---|---|
| `_push.ps1` | يستخرج توكن Git من مخزن Windows — لا مكان له في مستودع |
| `test-misar.ps1` | كان يحتوي توكن anon صريح |
| `check-wa-token.ps1` | يحتوي appId ثابت — منطق الحذف في لوحة Meta |
| `_qa_rent_probe.cjs` / `_qa_rent_probe.png` | QA script + screenshot (بيانات حقيقية) |
| `verify_anon_leaks.mjs` | أداة فحص مؤقتة |
| `check-scripts.cjs` | أداة فحص مؤقتة |
| `supabase/.temp/` | ملفات تشغيل محلية |
| `node_modules/` (من git index) | لا يجب تتبعها |

---

## 11) 🗄️ قاعدة البيانات (RLS)

**ما تم (migration `20261226_security_hardening.sql`):**
- حذف جدول `account_credentials` نهائياً (كلمات المرور النصية الصريحة).
- تقييد `app_settings` للزوار على الإعدادات العامة فقط (بدون العمولات / الرسوم / إعدادات المدير).
- منع anon نهائياً من القراءة على: `founder_settings`, `returns`, `user_data`, `push_subscriptions`,
  `whatsapp_notifications`, `founder_notifications`, `password_reset_otps`.
- منع anon نهائياً من الكتابة في `app_settings` (العدادات تُدار عبر Edge Function).
- إزالة أي سياسة `anon` قديمة قد تكون فُعّلت سابقاً.

**الإجراء المطلوب منك:**
- شغّل `supabase/migrations/20261226_security_hardening.sql` في Supabase SQL Editor.

---

## 12) 🔑 Hashing كلمات المرور

**ما تم:**
- **حذف كامل** لكل كود كان يخزن `plain_password` في جدول `account_credentials`
  (كان 4 مواضع: تسجيل الدخول، التسجيل، تغيير كلمة المرور، لوحة المؤسس).
- Supabase Auth يتولى bcrypt داخلياً على `auth.users` (لا يتدخل التطبيق).

**ملاحظة:** لا يوجد hashing على مستوى التطبيق — هذا صحيح (Supabase يستخدم bcrypt).
- استعادة كلمة المرور عبر OTP (`misar-auth-otp`) تخزن **hash** للرمز (HMAC-SHA256) وليس نصاً.
- زر «تعديل كلمة المرور» في لوحة المؤسس أُلغي (كان نصاً صريحاً فقط ولا يغيّر auth.users فعلياً).
- المدراء العامون لم يعودوا يرون كلمات المرور إطلاقاً.

---

## 13) 🕵️ Git History

**الفحص:**
- فحصت تاريخ git بالكامل بـ `git grep` بحثاً عن أنماط الأسرار:
  - `SI_SECRET_` (anon key) — موجود في ملفات `js/supabase.js` القديمة (طبيعي — مفتاح publishable).
  - `123456` (كلمة مرور المؤسس المكشوفة سابقاً) — موجودة في **السجل التاريخي فقط** (تم حذف الكود من HEAD).
  - لا وجود لـ `sk-` / `AIza` / `EAAA` / `ghp_` / `gho_` / `github_pat_` / توكن Meta / Twilio / CallMeBot.
  - `check-wa-token.ps1` و `test-misar.ps1` كانت في السجل التاريخي (تمت إزالتها من HEAD).

**الإجراء المطلوب منك (أمان تاريخي):**
- **غيّر كلمة مرور المؤسس فوراً** من Supabase Auth — كانت `123456` مكشوفة في السجل.
- **أعِد توليد توكن WhatsApp** من Meta (احتمال تسريب تاريخي).
- إذا كان المستودع public على GitHub، فكّر في:
  - استخدام `git filter-repo` / BFG لحذف هذه الملفات من التاريخ.
  - أو جعل المستودع private (مستحسن لموقع تجاري).
- فعّل 2FA على GitHub + Supabase.

---

## 14) ✅ التحقق النهائي

| الفحص | النتيجة |
|---|---|
| كل ملفات JS (front) — `node --check` | ✅ صفر أخطاء صياغة |
| كل ملفات Edge Function — deno strip-types check | ✅ صفر أخطاء صياغة |
| `_serve.cjs` يخدم index.html بالرؤوس الأمنية | ✅ 200 + كل الرؤوس |
| CSP meta في index.html | ✅ موجود |
| لا وجود لـ `Access-Control-Allow-Origin: *` في أي دالة | ✅ صفر |
| لا وجود لـ `account_credentials` / `plain_password` في الكود النشط | ✅ صفر |
| لا وجود لـ `sa3dgelany` / `123456` في HEAD | ✅ صفر |
| لا وجود لـ `x-debug-otp` / `debug_detail` | ✅ صفر |
| `node_modules` / QA scripts / .env — غير متتبعة | ✅ صفر |

---

## 15) 🎯 خطوة بخطوة: ما يجب عليك فعله الآن

1. **فوراً (قبل أي نشر):**
   - شغّل `supabase/migrations/20261226_security_hardening.sql` في Supabase SQL Editor.
   - غيّر كلمة مرور المؤسس (كانت مكشوفة في تاريخ git).
   - فعّل 2FA على حساب المؤسس في Supabase Auth + GitHub.
2. **نشر:**
   - `npx supabase functions deploy misar-ai --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-ai-chat --no-verify-jwt --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-auth-otp --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-whatsapp --no-verify-jwt --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-daily-report --no-verify-jwt --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-delete-user --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-rent-toggle --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-visit-counter --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-push-order --project-ref wwojtkxwmgkrudtevbcb`
   - `npx supabase functions deploy misar-founder-notify --project-ref wwojtkxwmgkrudtevbcb`
3. **الويب:**
   - ارفع `_headers` + `index.html` + `js/` + `_serve.cjs` إلى الاستضافة.
   - على Cloudflare Pages / Netlify: تأكد أن `_headers` في جذر الموقع.
4. **بعد النشر:**
   - افحص `https://securityheaders.com/?q=موقعك` → يجب أن تحصل على A أو A+.
   - جرّب `curl -I https://موقعك` → تأكد من رؤوس الأمان.
   - اختبر تسجيل الدخول والتسجيل واستعادة كلمة المرور (OTP) فعلياً.

---

## 📋 الملفات المعدّلة في هذا التدقيق

| الملف | التغيير |
|---|---|
| `supabase/functions/misar-ai/index.ts` | CORS allowlist + ترتيب الفحوصات + حد معدل للمؤسس + إخفاء تفاصيل خطأ المزود |
| `supabase/functions/misar-auth-otp/index.ts` | CORS allowlist + حدود معدل لكل IP + إزالة debug header + كلمة مرور قوية |
| `supabase/functions/misar-delete-user/index.ts` | CORS allowlist |
| `supabase/functions/misar-rent-toggle/index.ts` | CORS allowlist |
| `supabase/functions/misar-visit-counter/index.ts` | CORS allowlist + حد معدل 60/ساعة لكل IP |
| `supabase/functions/misar-whatsapp/index.ts` | CORS allowlist |
| `supabase/functions/misar-ai-chat/index.ts` | CORS allowlist |
| `supabase/functions/misar-push-order/index.ts` | CORS allowlist |
| `supabase/functions/misar-founder-notify/index.ts` | CORS allowlist |
| `js/supabase.js` | escapeHTML أقوى + showToast آمن + isSafeImageUrl + rate-limit للدخول + حذف تخزين كلمات المرور |
| `js/products.js` | isSafeImageUrl لصور المنتجات/البائعين + تهريب بيانات المستخدم في innerHTML + تعطيل مودال كلمات المرور |
| `index.html` | CSP + Referrer-Policy + nosniff meta + إزالة حقل كلمة المرور من لوحة المؤسس |
| `_headers` (جديد) | رؤوس أمان على مستوى الخادم |
| `_serve.cjs` | خادم تطوير مع نفس رؤوس الإنتاج + حماية path traversal |
| `.gitignore` (جديد) | منع تتبع الأسرار / node_modules / QA scripts |
| `supabase/migrations/20261226_security_hardening.sql` (جديد) | تشديد RLS + حذف account_credentials |
| **محذوفة** | `_push.ps1`, `test-misar.ps1`, `check-wa-token.ps1`, `_qa_rent_probe.*`, `verify_anon_leaks.mjs`, `check-scripts.cjs`, `supabase/.temp/`, `node_modules` (من git index) |
