export default async function run(page, ui) {
  // لا نعمل reload — نفس السياق: ننطلق من الصفحة أصلاً هنا
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(8000);
  const probe = await page.evaluate(() => {
    return {
      misar: typeof window.misarShowMyReports,
      appState: typeof window.appState,
      showScreen: typeof window.showScreen,
      supabase: typeof window.supabase,
      windowKeys: Object.keys(window).filter(k => /misar|appState|supabase|showScreen|showToast/i.test(k))
    };
  });
  return probe;
}
