export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // جرب نضيف inline script جديدة في الصفحة — هل يتنفذ؟
  const probe = await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.textContent = 'window.__testRan = 123;';
      s.onload = () => resolve('onload');
      s.onerror = () => resolve('onerror');
      document.body.appendChild(s);
      setTimeout(() => resolve('ran=' + window.__testRan), 100);
    });
  });
  // جرب سكربت خارجي جديد
  const probe2 = await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = '/js/misar-ai.js';
      s.onload = () => resolve('ext-onload');
      s.onerror = () => resolve('ext-onerror');
      document.body.appendChild(s);
      setTimeout(() => resolve('ext done, typeof=' + typeof window.misarSendToAI), 1000);
    });
  });
  return { probe, probe2 };
}
