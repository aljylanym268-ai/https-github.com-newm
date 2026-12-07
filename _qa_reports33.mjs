export default async function run(page, ui) {
  const { createServer } = await import('http');
  const server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html><head><script>window.a=1;</' + 'script></head><body>hi</body></html>'); });
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/t`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  const probe = await page.evaluate(() => window.a);
  server.close();
  return { probe };
}
