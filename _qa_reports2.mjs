export default async function run(page, ui) {
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.waitForTimeout(2500);
  // افحص كل سكربت external هل اتحمّل فعلاً
  const scripts = await page.evaluate(() =>
    Array.from(document.querySelectorAll('script[src]')).map(s => {
      const ok = s.dataset && s.dataset.loaded;
      return { src: s.src, ready: s.readyState || 'n/a' };
    })
  );
  return { scripts, errors: logs.filter(l => l.startsWith('error') || l.startsWith('PAGEERROR')) };
}
