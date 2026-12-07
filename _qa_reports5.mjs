export default async function run(page, ui) {
  await page.waitForTimeout(2000);
  // جرّب استدعاء الدالة مباشرة
  const res = await page.evaluate(() => {
    try {
      if (typeof window.misarShowMyReports === 'function') {
        window.misarShowMyReports();
        const scr = document.getElementById('misarMyReportsScreen');
        return { opened: !!scr, display: scr ? scr.style.display : null };
      }
      return { error: 'function undefined' };
    } catch (e) { return { error: e.message }; }
  });
  return res;
}
