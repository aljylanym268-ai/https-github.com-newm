export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  // افحص هل scripts فعلية present في DOM و type attribute
  const probe = await page.evaluate(() => {
    const scs = Array.from(document.querySelectorAll('script'));
    return scs.map(s => ({ src: s.src ? s.src.split('/').pop() : 'inline', type: s.type || '(default)', hasText: s.textContent ? s.textContent.slice(0, 60) : '' }));
  });
  return probe;
}
