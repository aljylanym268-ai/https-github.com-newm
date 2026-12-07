export default async function run(page, ui) {
  await page.waitForTimeout(2500);
  const scripts = await page.evaluate(() =>
    Array.from(document.querySelectorAll('script[src]')).map(s => {
      // probe: هل فيه innerHTML? نستخدم طريقة أخرى — نحاول الوصول لمتغير معروف من كل ملف
      return { src: s.src.split('/').pop(), parent: s.parentElement ? s.parentElement.tagName : 'none' };
    })
  );
  // شغّل كل دالة معروفة من كل ملف وارجع undefined إن مفيش
  const probe = await page.evaluate(() => {
    const fns = ['showScreen', 'loadProducts', 'addToCart', 'misarShowMyReports', 'misarOpenReportModal', 'toggleSellerPushNotifications', 'showChangePasswordModal', 'goBack'];
    const r = {};
    fns.forEach(f => { try { r[f] = typeof window[f]; } catch (e) { r[f] = 'ERR'; } });
    return r;
  });
  return { scripts, probe };
}
