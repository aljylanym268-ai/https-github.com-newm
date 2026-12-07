export default async function run(page) {
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.waitForTimeout(6000);
  const scripts = await page.evaluate(() =>
    [...document.querySelectorAll('script[src]')].map(s => s.src));
  const checks = await page.evaluate(() => ({
    mt: typeof window.openMisarAiAssistant,
    ai: typeof window.getMisarAiResponse,
    sb: typeof window.supabaseClient
  }));
  // جرّب كل سكربت بfetch وشوف الاستجابة
  const resps = [];
  for (const s of scripts) {
    try {
      const r = await page.evaluate(async (u) => { const rr = await fetch(u); return rr.status + ' ' + rr.headers.get('content-type'); }, s);
      resps.push(r + ' <- ' + s.split('/').pop());
    } catch (e) { resps.push('ERR ' + s); }
  }
  return { checks, errs, resps };
}
