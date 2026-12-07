export default async function run(page, ui) {
  // نضع listener على errors قبل التحميل من خلال route الذي يعدل الصفحة
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  // نضيف سكربت يعيد كل التحميل — نجرب عبر tag إضافة
  await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'js/reports.js';
      s.onload = () => resolve('LOADED');
      s.onerror = (e) => resolve('LOAD-ERROR');
      document.body.appendChild(s);
    });
  }).then(r => console.log('inject reports.js:', r));
  await page.waitForTimeout(1000);
  const probe = await page.evaluate(() => ({
    misar: typeof window.misarShowMyReports,
    openModal: typeof window.misarOpenReportModal
  }));
  return probe;
}
