const fs = require('fs');
const content = `export default async function run(page) {
  // افحص هل السكربتات تُنفَّذ في index.html بالفعل — عدّاد عالمي عبر البروكسي
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(String(e).slice(0, 300)));
  // حقن مستقبل علامة عبر addInitScript
  await page.addInitScript(() => {
    window.__execLog = [];
    document.addEventListener('DOMContentLoaded', () => window.__execLog.push('domcontentloaded'));
    window.addEventListener('load', () => window.__execLog.push('windowload'));
  });
  await page.goto('http://localhost:8399/index.html?bust=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(8000);
  const state = await page.evaluate(() => ({
    log: window.__execLog,
    sb: typeof window.supabaseClient,
    mt: typeof window.openMisarTechForm,
    navLinks: document.querySelectorAll('.nav-label').length
  }));
  return { state, jsErrors: jsErrors.slice(0, 8) };
}
`;
fs.writeFileSync('c:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/_qa_probe.mjs', content);
console.log('written');
