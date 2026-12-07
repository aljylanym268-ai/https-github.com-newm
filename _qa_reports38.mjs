export default async function run(page, ui) {
  const events = [];
  await page.context().addInitScript(() => {
    window.__s = [];
    window.addEventListener('error', e => window.__s.push('WINERR: ' + e.message + ' @ ' + String(e.filename || '').split('/').pop() + ':' + e.lineno));
    // سكربتات inline لا تطلق beforescriptexecute في chromium الجديد؟ نستخدم MutationObserver
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => {
        if (n.tagName === 'SCRIPT') window.__s.push('SCRIPT: ' + (n.src ? n.src.split('/').pop() : 'inline'));
      }));
    }).observe(document.documentElement, { childList: true, subtree: true });
  });
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => window.__s);
  return probe;
}
