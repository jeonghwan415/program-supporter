// v3.2 화면 테스트: 진행 상태 한 줄, 휴대폰 '설정 ▾', 가로 넘침, 작은 글씨, 버전 표시
// 사용: node tools/tests/test_v32_ui.js index.html .cache/shots
const { makeChecker, openPage, finish } = require('./_check');
const [, , htmlPath, outDir] = process.argv;
const c = makeChecker();
const allErrors = [];

// 화면 안에서 보이는 글자 중 14px보다 작은 것 / 가로로 넘치는지
const small = () => [...document.querySelectorAll('body *')].filter(e => e.offsetParent && e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14 && !e.closest('.paper, .a4, #paper, .doc, svg')).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 15));
const overflow = () => document.documentElement.scrollWidth - innerWidth;

(async () => {
  // ── PC ──
  {
    const { browser, page, errors } = await openPage(htmlPath, { viewport: { width: 1366, height: 900 } });
    console.log('\n[PC 1366px]');
    c.ok((await page.textContent('#progressLine')).includes('① 고르기 2/4'), '처음: 진행 상태 "① 고르기 2/4" (형태·날짜는 기본값이 있음)', await page.textContent('#progressLine'));
    await page.click('[data-kw="독서"]'); await page.click('[data-grade="초3"]');
    c.ok((await page.textContent('#progressLine')).includes('① 고르기 ✓'), '다 고르면 "① 고르기 ✓"', await page.textContent('#progressLine'));
    await page.click('#makeBtn'); await page.waitForSelector('[data-f="need"]');
    const t = await page.textContent('#progressLine');
    const checks = await page.evaluate(() => shownChecks(plan).filter(x => !x.ok).length);
    c.ok(t.includes(checks ? '확인할 곳 ' + checks : '계획서 ✓'), '2단계: 확인할 곳 수 = 점검 목록과 같음 (' + checks + ')', t);
    const nLog = await page.evaluate(() => logCount(plan));
    c.ok(t.includes('③ 일지 0/' + nLog) && t.includes('평가서 아직'), '일지 0/' + nLog + ' · 평가서 아직', t);
    c.ok(await page.isVisible('#modeBtn') && !(await page.isVisible('#toolsMore')), 'PC에서는 도구가 다 보이고 "설정 ▾"은 숨김');
    await page.click('#progressLine [data-ptab="eval"]');
    c.eq(await page.evaluate(() => [step, ui.tab]), [3, 'eval'], '"평가서" 누르면 3단계 평가서 탭으로');
    await page.click('#progressLine [data-pgo="2"]');
    c.eq(await page.evaluate(() => step), 2, '"② …" 누르면 2단계로');
    c.ok((await page.textContent('.foot, footer')).includes('v3.2'), '화면 아래 버전 표시 v3.2');
    if (outDir) await page.screenshot({ path: outDir + '/v32_pc_step2.png' });
    allErrors.push(...errors); await browser.close();
  }
  // ── 휴대폰 (390px, 360px) ──
  for (const w of [390, 360]) {
    const { browser, page, errors } = await openPage(htmlPath, { viewport: { width: w, height: 800 }, query: '' });
    console.log('\n[휴대폰 ' + w + 'px · 간단 모드]');
    c.ok(await page.isVisible('#toolsMore') && await page.isVisible('#ccChip') && !(await page.isVisible('#aiSetBtn')), '머리말: 저장 위치 + "설정 ▾"만 보임');
    await page.click('#toolsMore');
    c.ok(await page.isVisible('#aiSetBtn') && await page.isVisible('#modeBtn') && await page.isVisible('#tourBtn'), '"설정 ▾"을 누르면 AI 설정·모드·사용 안내가 보임');
    c.eq(await page.getAttribute('#toolsMore', 'aria-expanded'), 'true', '열림 상태를 화면 읽기 프로그램에 알림(aria-expanded)');
    await page.click('#toolsMore');
    c.ok(!(await page.isVisible('#aiSetBtn')), '다시 누르면 닫힘');
    c.ok(await page.evaluate(overflow) <= 0, '1단계: 가로로 넘치지 않음', await page.evaluate(overflow));
    await page.click('[data-kw="독서"]'); await page.click('[data-grade="초3"]'); await page.click('#makeBtn'); await page.waitForSelector('[data-f="need"]');
    c.ok(await page.evaluate(overflow) <= 0, '2단계: 가로로 넘치지 않음', await page.evaluate(overflow));
    await page.click('#progressLine [data-pgo="3"] >> nth=0');
    c.ok(await page.evaluate(overflow) <= 0, '3단계: 가로로 넘치지 않음', await page.evaluate(overflow));
    c.eq(await page.evaluate(small), [], '14px보다 작은 글자 없음 (종이 미리보기 빼고)');
    if (outDir) await page.screenshot({ path: outDir + '/v32_m' + w + '_step3.png' });
    allErrors.push(...errors); await browser.close();
  }
  finish(c, allErrors);
})();
