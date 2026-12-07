export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  // افحص هل السكربتات لديها no-cors أو انها لم تنفذ — نقيم سكربت خارجي مباشرة في window عبر fetch+eval
  const probe = await page.evaluate(async () => {
    const res = await fetch('/js/reports.js');
    const code = await res.text();
    try {
      eval(code);
      return 'evaled, misar=' + typeof window.misarShowMyReports;
    } catch (e) { return 'eval err: ' + e.message; }
  });
  return probe;
}
