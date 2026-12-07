export default async function run(page, ui) {
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'log') errs.push('LOG: ' + m.text()); });
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(8000);
  const probe = await page.evaluate(() => {
    return {
      rocket: undefined,
      misar: typeof window.misarShowMyReports
    };
  });
  return { probe, errs };
}
