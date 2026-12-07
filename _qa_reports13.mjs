export default async function run(page, ui) {
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  // ضع breakpoint في أول السكربت — نعطل كل script ونقيم يدوياً
  await page.reload({ waitUntil: 'domcontentloaded' });
  // نحقق هل السكربتات تعمل: نضيف علامة قبل التحميل
  await page.evaluate(() => { window.__test = 'before'; });
  // reload with init script
  const context = page.context();
  await context.addInitScript(() => {
    window.addEventListener('error', e => { window.__jsErrors = (window.__jsErrors || []); window.__jsErrors.push(e.message + ' @ ' + e.filename); });
    window.__jsErrors = [];
    const orig = Object.defineProperty;
    // نحاول أن نرصد كل سكربت
    document.addEventListener('beforescriptexecute', e => {
      if (e.target.src) window.__scriptLoaded = (window.__scriptLoaded || []); window.__scriptLoaded.push(e.target.src.split('/').pop());
    });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => ({
    jsErrors: window.__jsErrors,
    scriptsFired: (window.__scriptLoaded || []).slice(0, 30),
    misarShowMyReports: typeof window.misarShowMyReports
  }));
  return { probe, errors };
}
