export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // افحص هل في تقييم من trusted types - جرّب ننشر script من خلال HTML parser
  const probe = await page.evaluate(() => {
    // جرب نعمل innerHTML مع script — هل المشكلة في evaluator نفسه؟
    const div = document.createElement('div');
    div.innerHTML = '<script>window.__viaInnerHTML = 99;<\/script>';
    document.body.appendChild(div);
    return 'via=' + window.__viaInnerHTML;
  });
  // جرب مباشرة eval
  const probe2 = await page.evaluate(() => { window.__ev = 55; return 'ev=' + window.__ev; });
  // افحص لو هناك مشكلة في نفس الصفحة: السكربتات موجودة لكن لم تعمل؟
  const probe3 = await page.evaluate(() => {
    // من الصفحة نفسها حاول نحصل على دالة
    try {
      return 'from page: misar=' + typeof window.misarShowMyReports;
    } catch (e) { return 'err ' + e.message; }
  });
  return { probe, probe2, probe3 };
}
