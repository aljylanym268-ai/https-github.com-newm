export default async function run(page, ui) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
  const probe = await page.evaluate(() => {
    const keys = Object.keys(window);
    return { count: keys.length, sample: keys.slice(0, 30) };
  });
  return probe;
}
