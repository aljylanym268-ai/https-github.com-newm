export default async function run(page, ui) {
  // المشكلة قد تكون أن addInitScript لا يشتغل مع file/http — جرب تقييم مباشر من الخطأ عبر Service Worker
  // دعنا نتأكد: هل supabase vendor script ظهر في window بعد second chance?
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // السكربتات الموجودة أصلاً ما تنفذت. جرب أعد تنفيذهم بالترتيب:
  const result = await page.evaluate(async () => {
    const out = [];
    // vendor
    const v = await fetch('/vendor/supabase.js').then(r => r.text());
    (0, eval)(v); out.push('vendor: supabase=' + typeof window.supabase);
    const s = await fetch('/js/supabase.js').then(r => r.text());
    (0, eval)(s); out.push('supabase.js: appState=' + typeof window.appState + ' supabaseClient=' + typeof window.supabaseClient);
    const r = await fetch('/js/reports.js').then(r => r.text());
    (0, eval)(r); out.push('reports.js: misar=' + typeof window.misarShowMyReports);
    return out;
  });
  return result;
}
