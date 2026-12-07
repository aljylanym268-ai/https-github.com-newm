export default async function run(page, ui) {
  const msgs = [];
  page.on('console', m => msgs.push(m.type() + ': ' + m.text()));
  await page.goto('file:///C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(8000);
  const logs = msgs.filter(x => x.includes('🚀') || x.includes('بدأ'));
  return { logs, total: msgs.length, sample: msgs.slice(0, 10) };
}
