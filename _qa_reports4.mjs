export default async function run(page, ui) {
  await page.waitForTimeout(2000);
  // inline scripts هل اتنفذوا؟
  const probe = await page.evaluate(() => {
    const inline = Array.from(document.querySelectorAll('script:not([src])')).length;
    // حاول نعرف هل هناك script بيتنفذ أصلاً — علامة على DOMContentLoaded
    const marker = window.__appReady || window.__misarReady || 'none';
    return { inlineScripts: inline, marker, bodyClass: document.body.className, hasAppContent: document.body.innerText.length };
  });
  return probe;
}
