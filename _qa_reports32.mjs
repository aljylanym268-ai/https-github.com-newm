export default async function run(page, ui) {
  // اختبار معزول: صفحة HTML بسيطة فيها سكربت
  const html = '<html><head><script>window.a=1;<\/script></head><body>hi</body></html>';
  const { createServer } = await import('http');
  const server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html); });
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const probe = await page.evaluate(() => window.a);
  server.close();
  return { probe };
}
