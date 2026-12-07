export default async function run(page, ui) {
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(4000);
  // هل inline script فيه break او return? جرّب نعرف هل حدث خطأ في execution
  // الحل: نضيف listener قبل التحميل — عبر route الذي يعدل HTML
  await page.route('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', async route => {
    const res = await route.fetch();
    let html = (await res.text()).replace('</body>', `<script>window.onerror=function(m,s,l,c,e){window.__errs=(window.__errs||[]);window.__errs.push(m+' @ '+(s||'').split('/').pop()+':'+l);};</script></body>`);
    await route.fulfill({ response: res, body: html, contentType: 'text/html; charset=utf-8' });
  });
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => ({ errs: window.__errs, misar: typeof window.misarShowMyReports }));
  return probe;
}
