export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  // هل supabase vendor script يتنفذ؟
  const probe = await page.evaluate(() => {
    return {
      supabaseType: typeof window.supabase,
      // هل vendor script موجود بالفعل في DOM
      vendorLoaded: !!document.querySelector('script[src*="vendor/supabase"]')
    };
  });
  // جرب ننفذ vendor script يدوياً
  const probe2 = await page.evaluate(async () => {
    const res = await fetch('/vendor/supabase.js');
    const code = await res.text();
    try { (0, eval)(code); return 'evaled, typeof supabase=' + typeof window.supabase; }
    catch (e) { return 'eval err: ' + e.message; }
  });
  return { probe, probe2 };
}
