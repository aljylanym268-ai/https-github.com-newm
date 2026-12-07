export default async function run(page, ui) {
  const results = { errors: [] };
  // انتظار التحميل
  await page.waitForFunction(() => typeof window.openMisarAiAssistant === 'function', null, { timeout: 60000 });
  // الانتقال لشاشة MISAR TECH مباشرة
  await page.evaluate(() => {
    if (typeof showScreen === 'function') showScreen('misarTechScreen');
  });
  await page.waitForTimeout(800);
  results.screenShown = await page.evaluate(() => !document.getElementById('misarTechScreen').classList.contains('hidden'));
  // فحص وجود الزر الجديد
  const btn = await page.evaluate(() => {
    const b = [...document.querySelectorAll('#misarTechScreen button')].find(x => x.textContent.includes('مساعد صياغة'));
    return b ? { found: true, onclick: b.getAttribute('onclick') } : { found: false };
  });
  results.assistantButton = btn;
  // فتح المساعد
  await page.evaluate(() => window.openMisarAiAssistant && openMisarAiAssistant());
  await page.waitForTimeout(500);
  results.modalActive = await page.evaluate(() => document.getElementById('misarAiAssistantModal').classList.contains('active'));
  // كتابة نص خام والضغط على الزر (ستفشل الشبكة غالباً لكن يجب أن تظهر رسالة خطأ واضحة وليس انهيار)
  await page.evaluate(() => { document.getElementById('mtAiRawInput').value = 'عايز موقع صغير لبيع المنتجات اللي عندي، العميل يطلب وي دفع عند الاستلام'; });
  await page.click('#mtAiLearnBtn');
  await page.waitForTimeout(8000);
  results.errorShown = await page.evaluate(() => document.getElementById('mtAiAssistantError').textContent);
  results.statusHidden = await page.evaluate(() => document.getElementById('mtAiAssistantStatus').style.display === 'none');
  results.btnEnabled = await page.evaluate(() => !document.getElementById('mtAiLearnBtn').disabled);
  // تعبئة النتيجة يدوياً واختبار النسخ والإرسال (بدون تأكيد — نتحقق من كود الدوال)
  results.resultAreaExists = await page.evaluate(() => !!document.getElementById('mtAiResultArea'));
  results.functionsExported = await page.evaluate(() =>
    ['openMisarAiAssistant', 'closeMisarAiAssistant', 'clearMisarAiAssistantInput', 'misarAiRewriteRequest', 'editMisarAiResult', 'copyMisarAiResult', 'submitMisarAiRequest'].every(f => typeof window[f] === 'function'));
  // إغلاق
  await page.evaluate(() => closeMisarAiAssistant());
  results.modalClosed = await page.evaluate(() => !document.getElementById('misarAiAssistantModal').classList.contains('active'));
  return results;
}
