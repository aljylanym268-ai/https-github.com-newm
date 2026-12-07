export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  // نبحث عن السكربتات في main frame — نستخدم mainFrame
  const frame = page.mainFrame();
  const probe = await frame.evaluate(() => ({ misar: typeof window.misarShowMyReports, appState: typeof window.appState }));
  return probe;
}
