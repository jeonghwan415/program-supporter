// 옛 버전 index.html로 계획서를 하나 만들고 localStorage를 그대로 저장해 '옛 저장 자료 견본'을 만듭니다.
// 사용: node tools/tests/fixtures/make_fixtures.js <옛 index.html> <버전 이름>
// (git show da53cdc:index.html > /tmp/v22.html 처럼 옛 파일을 꺼내서 씁니다)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const [, , htmlPath, name] = process.argv;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(htmlPath) + '?full');
  await page.evaluate(() => { localStorage.setItem('cc.tour.ps', '1'); });
  await page.reload(); await page.waitForTimeout(700); await page.keyboard.press('Escape');
  await page.click('[data-kw="독서"]');
  await page.click('[data-grade="초3"]'); await page.click('[data-grade="초4"]');
  await page.fill('#centerName, [data-f="center"], input[placeholder*="지역아동센터"]', '○○지역아동센터').catch(() => {});
  await page.click('#makeBtn'); await page.waitForTimeout(700);
  // 2단계에서 선생님이 고친 문장 (보존되는지 확인용)
  const need = page.locator('[data-f="need"]').first();
  await need.fill('견본: 선생님이 직접 고친 필요성 문장입니다. 두 번째 문장입니다.');
  await need.blur(); await page.waitForTimeout(300);
  const ls = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('ps.')) o[k] = localStorage.getItem(k); } return o; });
  fs.writeFileSync(path.join(__dirname, 'legacy_' + name + '.json'), JSON.stringify({ version: name, made: new Date().toISOString().slice(0, 10), localStorage: ls }, null, 1));
  console.log(name, Object.keys(ls));
  await browser.close();
})();
