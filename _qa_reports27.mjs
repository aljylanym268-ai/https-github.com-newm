export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // قيم Inline script ونفذها يدويا
  const probe = await page.evaluate(() => {
    const inline = document.querySelector('script:not([src])');
    const code = inline.textContent;
    try {
      const fn = new Function(code);
      return { execOk: true, codeStart: code.slice(0, 80) };
    } catch (e) { return { execError: e.message, codeStart: code.slice(0, 80) }; }
  });
  return probe;
}
