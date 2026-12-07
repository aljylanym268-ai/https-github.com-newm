export default async function run(page, ui) {
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(5000);
  const probe = await page.evaluate(() => {
    const keys = Object.keys(window);
    return {
      total: keys.length,
      misar: keys.filter(k => k.toLowerCase().includes('misar')),
      app: keys.filter(k => k === 'appState' || k === 'supabaseClient' || k === 'showScreen'),
      hasLoading: !!document.getElementById('loadingOverlay')
    };
  });
  return { probe, errs };
}
