// v3.2 회귀 테스트: 계산 값 · 옛 저장 자료 · 예외 상황
// 사용: node tools/tests/test_v32_regression.js index.html .cache/shots
// 예전 테스트와 달리 값이 기대와 다르면 실패해요.
const fs = require('fs'), path = require('path');
const { makeChecker, openPage, finish } = require('./_check');
const [, , htmlPath, outDir] = process.argv;
const c = makeChecker();
const allErrors = [];

(async () => {
  // ─────────────── A. 계산 (AI를 쓰지 않는 규칙) ───────────────
  {
    const { browser, page, errors } = await openPage(htmlPath);
    console.log('\n[A] 계산 규칙');
    c.eq(await page.evaluate(() => targetText(['초3', '초4'])), '초3~초4', '대상: 이어진 학년은 ~로');
    c.eq(await page.evaluate(() => targetText(['초1', '초3'])), '초1·초3', '대상: 떨어진 학년은 ·로');
    c.eq(await page.evaluate(() => targetText(GRADES.slice())), '전체 아동(초1~중학생)', '대상: 모두 고르면 전체 아동');
    const iso = 'ds => ds.map(d => toISO(d))';
    // 2026-05-25(월)은 부처님오신날(5/24 일) 대체공휴일
    c.eq(await page.evaluate(`(${iso})(computeDates('2026-05-04', 'week1', 4, ''))`), ['2026-05-04', '2026-05-11', '2026-05-18', '2026-06-01'], '주 1회: 대체공휴일(5/25) 건너뜀');
    // 주 2회 +3·+4일, 9/24 추석 연휴, 10/5 개천절 대체공휴일
    c.eq(await page.evaluate(`(${iso})(computeDates('2026-09-21', 'week2', 4, ''))`), ['2026-09-21', '2026-09-28', '2026-10-01', '2026-10-08'], '주 2회: 추석·개천절 대체공휴일 건너뜀');
    // 평일 매일: 설 연휴(2/16~18) 건너뜀
    c.eq(await page.evaluate(`(${iso})(computeDates('2026-02-13', 'daily', 3, ''))`), ['2026-02-13', '2026-02-19', '2026-02-20'], '평일 매일: 주말·설 연휴 건너뜀');
    c.eq(await page.evaluate(`(${iso})(computeDates('2026-03-09', 'week1', 3, '3/16'))`), ['2026-03-09', '2026-03-23', '2026-03-30'], '센터 쉬는 날(3/16) 건너뜀');
    // 만족도: 1~5점 응답 수 → 평균·4점 이상 비율
    const st = await page.evaluate(() => surveyStats({ survey: ['q1', 'q2'], evalr: { counts: [[0, 0, 1, 4, 5], [0, 0, 2, 2, 6]] } }));
    c.eq([+st.avg.toFixed(2), Math.round(st.top), st.people], [4.4, 85, 10], '만족도: 평균 4.4점, 4점 이상 85%, 응답 10명');
    c.ok(st.summary.includes('목표 80% 달성'), '만족도: 80% 넘으면 "달성"', st.summary);
    c.eq(await page.evaluate(() => surveyStats({ survey: ['q1'], evalr: { counts: [['', '', '', '', '']] } })), null, '만족도: 응답이 없으면 계산하지 않음');
    // 목표 인원 = 올림(인원 × 비율) — 모든 키워드 × 인원 1~30명
    const bad = await page.evaluate(() => {
      const wrong = []; const keep = JSON.parse(JSON.stringify(input));
      for (const kw of Object.keys(KEYWORDS)) for (let n = 1; n <= 30; n++) {
        Object.assign(input, { type: 'regular', keyword: kw, custom: '', grades: ['초3'], count: n, sessions: 8, start: '2026-03-09', freq: 'week1' });
        const p = buildPlan(input);
        p.goals.forEach(g => {
          const m = g.text.match(/(\d+)명\((\d+)%\)/);
          if (m && +m[1] !== Math.ceil(n * +m[2] / 100)) wrong.push(kw + ' ' + n + '명: ' + g.text);
        });
        const att = p.goals.find(g => g.text.includes('출석률'));
        if (!att || !att.reason.includes('평균 ' + Math.ceil(8 * 0.8) + '회')) wrong.push(kw + ' 출석 목표 근거');
      }
      Object.assign(input, keep); return wrong;
    });
    c.eq(bad.slice(0, 3), [], '목표 인원 = 올림(인원 × 비율), 키워드 ' + await page.evaluate(() => Object.keys(KEYWORDS).length) + '개 × 1~30명 전부');
    allErrors.push(...errors); await browser.close();
  }

  // ─────────────── B. 옛 버전 저장 자료가 그대로 열리는지 ───────────────
  console.log('\n[B] 옛 저장 자료 (tools/tests/fixtures/legacy_*.json)');
  for (const f of fs.readdirSync(path.join(__dirname, 'fixtures')).filter(x => /^legacy_.*\.json$/.test(x)).sort()) {
    const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'));
    const { browser, page, errors } = await openPage(htmlPath, { init: `if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded','1'); localStorage.clear(); const d = ${JSON.stringify(fx.localStorage)}; for (const k in d) localStorage.setItem(k, d[k]); }` });
    const old = fx.localStorage['ps.plans'] ? Object.values(JSON.parse(fx.localStorage['ps.plans']))[0].plan : JSON.parse(fx.localStorage['ps.draft']).plan;
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const all = JSON.parse(localStorage.getItem('ps.plans') || '{}'); const e = Object.values(all)[0]; return { n: Object.keys(all).length, title: e && e.plan.title, need: e && e.plan.need, keys: e ? Object.keys(e.plan) : [], listed: document.querySelectorAll('#plansList [data-popen]').length }; });
    c.eq(r.n, 1, fx.version + ': 내 프로그램 1개로 열림');
    c.eq(r.title, old.title, fx.version + ': 제목 그대로 (' + old.title + ')');
    c.eq(r.need, old.need, fx.version + ': 선생님이 고친 필요성 문장 그대로');
    c.ok(r.listed >= 1, fx.version + ': 화면 목록에 보임', r.listed);
    // 열어서 2단계 → 다시 저장해도 옛 칸이 지워지지 않는지
    await page.click('#plansList [data-popen]');
    await page.waitForSelector('#step2:not([hidden])', { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => { saveDraft(); const e = Object.values(JSON.parse(localStorage.getItem('ps.plans')))[0]; return { keys: Object.keys(e.plan), goals: e.plan.goals.map(g => g.text), need: e.plan.need, logs: e.plan.logs.length }; });
    c.eq(Object.keys(old).filter(k => !after.keys.includes(k)), [], fx.version + ': 다시 저장해도 옛 칸이 빠지지 않음');
    c.eq(after.goals, old.goals.map(g => g.text), fx.version + ': 목표 문장 그대로');
    c.eq(after.logs, old.logs.length, fx.version + ': 일지 ' + old.logs.length + '개 그대로');
    allErrors.push(...errors.map(e => fx.version + ' ' + e)); await browser.close();
  }

  // ─────────────── C. 예외 상황 ───────────────
  console.log('\n[C] 예외 상황');
  {
    const { browser, page, errors } = await openPage(htmlPath, { init: `if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s','1'); localStorage.setItem('ps.plans', '{망가진 자료'); localStorage.setItem('ps.cur', '"없는-id"'); localStorage.setItem('ps.ui', 'null'); }` });
    await page.waitForTimeout(500);
    c.ok(await page.isVisible('#typeChips'), '망가진 저장 자료·없는 id: 오류 없이 1단계가 열림');
    c.eq(errors, [], '망가진 저장 자료: 페이지 오류 0개');
    allErrors.push(...errors); await browser.close();
  }
  {
    const { browser, page, errors } = await openPage(htmlPath);
    await page.setInputFiles('#restoreIn', { name: 'something.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await page.waitForTimeout(300);
    c.ok((await page.textContent('#bubble')).includes('백업 파일이 아니에요'), '백업이 아닌 파일 불러오기 → 안내');
    await page.setInputFiles('#restoreIn', { name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('이건 JSON이 아님') });
    await page.waitForTimeout(300);
    c.ok((await page.textContent('#bubble')).includes('백업 파일이 아니에요'), 'JSON이 아닌 파일 → 안내');
    c.eq(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ps.plans') || '{}')).length), 0, '잘못된 파일은 아무것도 바꾸지 않음');
    // 저장 공간이 가득 찼을 때: 조용히 사라지지 않고 알려 줘야 함
    await page.click('[data-kw="독서"]'); await page.click('[data-grade="초3"]'); await page.click('#makeBtn');
    await page.waitForSelector('[data-f="need"]');
    await page.evaluate(() => { const orig = Storage.prototype.setItem; window.__restoreLS = () => { Storage.prototype.setItem = orig; }; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('ps.plans')) { const e = new Error('가득 참'); e.name = 'QuotaExceededError'; throw e; } return orig.call(this, k, v); }; });
    await page.fill('[data-f="need"]', '저장 공간 시험 문장입니다.'); await page.locator('[data-f="need"]').blur(); await page.waitForTimeout(400);
    const msg = (await page.textContent('#bubble')) + ' ' + (await page.textContent('#toast'));
    c.ok(/저장 공간|저장하지 못/.test(msg), '저장 공간이 가득 차면 선생님께 알려 줌', msg.slice(0, 80));
    await page.evaluate(() => window.__restoreLS());
    allErrors.push(...errors); await browser.close();
  }

  finish(c, allErrors);
})();
