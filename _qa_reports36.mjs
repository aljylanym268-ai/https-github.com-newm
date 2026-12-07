export default async function run(page, ui) {
  await page.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  // ننفذ كل سكربت على حدة ونعرف أي واحد فشل
  const probe = await page.evaluate(async () => {
    const files = ['js/supabase.js?v=20261102-1', 'js/push-notifications.js', 'js/online-users.js', 'js/misar-ai.js', 'js/misar-tech.js', 'js/admin-dashboard.js', 'js/admin-banners.js', 'js/admin-locations.js', 'js/general-manager.js', 'js/founder-notes.js?v=20261102-1', 'js/gm-chat.js?v=20261028-1', 'js/banners.js', 'js/products.js', 'js/product.js', 'js/reports.js?v=20261202-1', 'js/cart.js', 'js/returns.js', 'js/founder-control-center.js'];
    const results = {};
    for (const f of files) {
      const res = await fetch(f);
      const code = await res.text();
      try { new Function(code)(); results[f] = 'OK'; }
      catch (e) { results[f] = 'ERR: ' + e.message.slice(0, 120); }
    }
    return results;
  });
  return probe;
}
