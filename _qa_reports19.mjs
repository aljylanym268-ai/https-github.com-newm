export default async function run(page, ui) {
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // هل كود داخل iframe؟
  const frames = page.frames().map(f => f.url());
  // افحص السياق: هل window مختلف؟
  const probe = await page.evaluate(() => ({
    top: window === window.top,
    misar: typeof window.misarShowMyReports,
    windowKeys: Object.keys(window).length
  }));
  return { frames, probe };
}
