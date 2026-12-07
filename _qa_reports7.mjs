export default async function run(page, ui) {
  // نتحقق هل المشكلة كل السكربتات مالودين أصلاً — نجيب من network
  const responses = [];
  page.on('response', r => { if (r.url().endsWith('.js') || r.url().includes('.js?')) responses.push(r.status() + ' ' + r.url().split('/').pop()); });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(3000);
  return { responses };
}
