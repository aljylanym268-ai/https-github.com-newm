export default async function run(page, ui) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const probe = await page.evaluate(() => {
    const keys = Object.keys(window);
    return { misarKeys: keys.filter(k => k.toLowerCase().includes('misar')), appState: typeof window.appState, supabaseClient: typeof window.supabaseClient, showScreen: typeof window.showScreen };
  });
  return probe;
}
