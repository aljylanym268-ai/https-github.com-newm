export default async function run(page, ui) {
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // جرب استدعاء دالة من inline script مباشرة — هل inline script نفذ؟
  const probe = await page.evaluate(() => {
    const inline = document.querySelector('script:not([src])');
    return {
      inlineExists: !!inline,
      inlineStart: inline ? inline.textContent.slice(0, 100) : null,
      inlineLength: inline ? inline.textContent.length : 0,
      // حاول نحصل على أي أثر للتنفيذ
      domContentLoadedFired: performance.timing.domContentLoadedEventEnd > 0
    };
  });
  return probe;
}
