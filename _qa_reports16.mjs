export default async function run(page, ui) {
  await page.context().addInitScript(() => {
    window.__scripts = [];
    document.addEventListener('beforescriptexecute', e => { try { window.__scripts.push('before:' + (e.target.src || 'inline').split('/').pop()); } catch (x) { } });
    document.addEventListener('afterscriptexecute', e => { try { window.__scripts.push('after:' + (e.target.src || 'inline').split('/').pop()); } catch (x) { } });
    window.addEventListener('error', e => { try { window.__scripts.push('ERR: ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno); } catch (x) { } });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => {
    const s = window.__scripts || [];
    return { events: s.slice(0, 60), errs: s.filter(x => String(x).startsWith('ERR')), misar: typeof window.misarShowMyReports, appState: typeof window.appState };
  });
  return probe;
}
