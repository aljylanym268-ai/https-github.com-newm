export default async function run(page, ui) {
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  // انتظر تحميل كل السكربتات
  await page.waitForTimeout(3000);
  const checks = await page.evaluate(() => ({
    misarShowMyReports: typeof window.misarShowMyReports,
    misarOpenReportModal: typeof window.misarOpenReportModal,
    appState: typeof window.appState,
    menuItem: !!document.getElementById('misarMyReportsMenuItem'),
    menuItemDisplay: document.getElementById('misarMyReportsMenuItem') ? document.getElementById('misarMyReportsMenuItem').style.display : 'N/A',
  }));
  // جرّب الضغط على الزر
  const btn = document => document.getElementById('misarMyReportsMenuItem');
  let clickResult = 'no-button';
  try {
    const b = await page.$('#misarMyReportsMenuItem');
    if (b) {
      await b.click();
      await page.waitForTimeout(1000);
      const scr = await page.$('#misarMyReportsScreen');
      clickResult = scr ? ('screen-open, display=' + await scr.evaluate(el => el.style.display)) : 'screen-not-created';
    }
  } catch (e) { clickResult = 'click-error: ' + e.message; }
  return { checks, clickResult, errors: logs.filter(l => l.startsWith('error') || l.startsWith('PAGEERROR')) };
}
