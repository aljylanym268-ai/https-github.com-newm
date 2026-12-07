export default async function run(page, ui) {
  const scriptEvents = [];
  await page.context().addInitScript(() => {
    window.__scripts = [];
    document.addEventListener('beforescriptexecute', e => window.__scripts.push('before:' + (e.target.src || 'inline').split('/').pop()));
    window.addEventListener('error', e => window.__scripts.push('ERR: ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(5000);
  const probe = await page.evaluate(() => ({ scripts: window.__scripts || 'NONE', misar: typeof window.misarShowMyReports }));
  return probe;
}
