export default async function run(page, ui) {
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('response', r => {
    if (r.status() >= 400 && r.url().includes('.js')) errs.push('JS ' + r.status() + ' ' + r.url());
  });
  // أنصت لكل الخطأ أثناء التحميل كامل
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const probe = await page.evaluate(() => ({
    showMyReports: typeof window.misarShowMyReports,
    openModal: typeof window.misarOpenReportModal,
    toast: typeof window.showToast,
    showScreen: typeof window.showScreen,
    appStateType: typeof window.appState,
    supabaseClient: typeof window.supabaseClient,
  }));
  return { probe, errs };
}
