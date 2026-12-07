export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // الفرق: eval يعمل لكن innerHTML/inline script لا تعمل. هذا شكل خاص بـ patchright
  // هل السكربتات الأصلية تعمل في صفحة فعلية للمستخدم؟
  // جرب صفحة ثانية بسيطة
  const probe = await page.evaluate(() => {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = '/js/reports.js';
      s.addEventListener('load', () => resolve('loaded:' + typeof window.misarShowMyReports));
      s.addEventListener('error', (e) => resolve('err event'));
      document.body.appendChild(s);
      setTimeout(() => resolve('t/o:' + typeof window.misarShowMyReports), 3000);
    });
  });
  return { probe };
}
