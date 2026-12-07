export default async function run(page, ui) {
  const scriptEvents = [];
  await page.context().addInitScript(() => {
    window.__scripts = [];
    document.addEventListener('beforescriptexecute', e => { window.__scripts.push('before:' + (e.target.src || 'inline').split('/').pop()); });
    document.addEventListener('afterscriptexecute', e => { window.__scripts.push('after:' + (e.target.src || 'inline').split('/').pop()); });
    window.addEventListener('error', e => { window.__scripts.push('ERR: ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
    window.__trapConsole = [];
    const origError = console.error;
    console.error = (...a) => { window.__trapConsole.push(a.map(x => String(x)).join(' ')); origError(...a); };
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => ({ events: (window.__scripts || []).filter(x => !x.startsWith('after:') || x.includes('reports') || x.includes('supabase.js?')).slice(0, 60), errs: window.__scripts.filter(x => x.startsWith('ERR')), consoleErr: window.__trapConsole, misar: typeof window.misarShowMyReports }));
  return probe;
}
