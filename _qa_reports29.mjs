export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  // هل يوجد Trusted Types أو غيره؟ حاول نضيف سكربت عبر appendChild بدون textContent — عبر src
  const probe = await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = '/js/reports.js';
      s.onload = () => resolve('onload, typeof=' + typeof window.misarShowMyReports);
      s.onerror = () => resolve('onerror');
      document.body.appendChild(s);
      setTimeout(() => resolve('timeout, typeof=' + typeof window.misarShowMyReports), 2000);
    });
  });
  const probe2 = await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.textContent = 'window.__x = 7;';
      document.body.appendChild(s);
      setTimeout(() => resolve('x=' + window.__x), 500);
    });
  });
  // هل المشكلة trusted policy? افحص trustedTypes
  const probe3 = await page.evaluate(() => typeof window.trustedTypes !== 'undefined' ? window.trustedTypes.defaultPolicy : 'none');
  return { probe, probe2, probe3 };
}
