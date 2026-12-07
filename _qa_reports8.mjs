export default async function run(page, ui) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(3000);
  // هناك احتمال ان السكربتات اتحملت لكن الكود مكتوب في IIFE او module scope
  // جرّب مباشرة إن misarShowMyReports global متاح من السياق الرئيسي
  const probe = await page.evaluate(() => {
    const keys = Object.keys(window).filter(k => k.toLowerCase().includes('misar') || k === 'appState' || k === 'supabaseClient' || k === 'showScreen');
    return { globals: keys.slice(0, 50) };
  });
  return probe;
}
