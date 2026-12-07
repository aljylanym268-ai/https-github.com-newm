export default async function run(page, ui) {
  // خد سيرفر محلي
  const { createServer } = await import('http');
  const fs = await import('fs');
  const path = await import('path');
  const root = 'C:/Users/FUJITSU/OneDrive/Documents/GitHub/https-github.com-newm';
  const server = createServer((req, res) => {
    const p = req.url.split('?')[0];
    const fp = path.join(root, p === '/' ? 'index.html' : p);
    try {
      const data = fs.readFileSync(fp);
      const ext = path.extname(fp);
      const ct = ext === '.js' ? 'text/javascript' : ext === '.html' ? 'text/html; charset=utf-8' : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': ct });
      res.end(data);
    } catch (e) { res.writeHead(404); res.end('nf'); }
  });
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;

  // حقن error trap
  await page.route(`http://localhost:${port}/`, async route => {
    const res = await route.fetch();
    const html = (await res.text()).replace('</body>', '<script>window.__errs=[];window.onerror=function(m,s,l){window.__errs.push(m+" @ "+String(s||"").split("/").pop()+":"+l);return false;};</script></body>');
    await route.fulfill({ response: res, body: html, contentType: 'text/html; charset=utf-8' });
  });

  await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  const probe = await page.evaluate(() => ({ errs: window.__errs, misar: typeof window.misarShowMyReports, appState: typeof window.appState }));
  server.close();
  return probe;
}
