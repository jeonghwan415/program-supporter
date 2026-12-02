// v3.2 AI 문장 다듬기 테스트 — 진짜 키·진짜 AI 없이, 가짜 AI 응답으로 안전장치를 확인해요
// 사용: node tools/tests/test_v32_ai.js index.html .cache/shots
// ※ 진짜 Claude API로 돌려 본 결과는 이 테스트에 들어 있지 않아요 (키가 필요해서 사람이 직접 확인).
const { makeChecker, openPage, finish } = require('./_check');
const [, , htmlPath, outDir] = process.argv;
const c = makeChecker();

(async () => {
  // v3.2.1: 가짜 서버가 일부러 401·429·끊김을 보내면 브라우저가 콘솔에 남기는 오류는 문구가 브라우저마다 달라요.
  // 그래서 문구 목록 대신 '일부러 실패시키는 동안 + api.anthropic.com 요청에서 생긴 오류'만 예상된 오류로 따로 모으고(expectingErrorsFrom),
  // 실제로 요청이 나갔는지·별이 안내·계획서가 그대로인지로 검증해요. 그 밖의 콘솔 오류는 모두 실패예요.
  const { browser, page, errors, expectingErrorsFrom } = await openPage(htmlPath);
  // ── 가짜 AI 서버 ──
  const queue = []; const sent = [];
  await page.route('https://api.anthropic.com/**', async route => {
    sent.push({ headers: route.request().headers(), body: JSON.parse(route.request().postData() || '{}') });
    const r = queue.shift() || { status: 500, body: '{}' };
    if (r.abort) return route.abort('internetdisconnected');
    await route.fulfill({ status: r.status, contentType: 'application/json', body: r.body });
  });
  const reply = obj => ({ status: 200, body: JSON.stringify({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }], stop_reason: 'end_turn' }) });
  const bubble = async () => (await page.textContent('#bubble')) + ' ' + (await page.textContent('#toast'));
  const P = f => page.evaluate(f);

  // ── 1) 순수 함수 (AiGuard) ──
  console.log('\n[1] AiGuard 순수 함수');
  c.eq(await P(() => AiGuard.nums('참여 아동 10명(80%) 이상, 2026.3.9 시작')), ['10', '2026', '3', '80', '9'], '숫자·날짜 뽑기');
  c.ok(await P(() => AiGuard.sameNums('8명(80%)이 3회', '3회 동안 8명, 즉 80%가')), '순서가 달라도 같은 숫자면 같음');
  c.ok(!(await P(() => AiGuard.sameNums('10명', '열 명'))), '숫자를 글자로 바꾸면(10명→열 명) 다름으로 봄');
  c.eq(await P(() => AiGuard.privacy({ memo: '보호자 010-1234-5678', need: '문의 a@b.kr' })), ['memo에 전화번호', '필요성에 이메일 주소'], '개인정보(전화번호·이메일) 찾기');
  c.eq(await P(() => AiGuard.diff('가 나 다', '가 라 다').map(x => x.t + x.s).join('|')), '=가 |-나|+라|= 다', '낱말 비교(지운 말·새 말)');

  // ── 2) 키 보관 ──
  console.log('\n[2] API 키 보관');
  await page.click('[data-kw="독서"]'); await page.click('[data-grade="초3"]');
  await page.fill('#requests', '도서관 견학을 꼭 넣어 주세요');
  await page.click('#makeBtn'); await page.waitForSelector('[data-f="need"]');
  c.ok(!(await page.isVisible('#aiBtn')), '키가 없으면 AI 버튼이 없음');
  await page.click('#aiSetBtn'); await page.fill('#aiKey', '잘못된키'); await page.click('#aiSave');
  c.ok((await bubble()).includes('키 모양이 달라요'), "'sk-ant-'로 시작하지 않는 키는 저장하지 않음");
  await page.fill('#aiKey', 'sk-ant-test-0123456789abcdef'); await page.click('#aiSave');
  const ks = await P(() => ({ s: sessionStorage.getItem('ps.aiKey.session'), l: localStorage.getItem('ps.aiKey') }));
  c.eq([ks.s, ks.l], ['sk-ant-test-0123456789abcdef', null], '기본: 이 창에만 저장(sessionStorage), 컴퓨터(localStorage)에는 없음');
  c.ok(await page.isVisible('#aiBtn'), '키를 넣으면 AI 버튼이 보임');

  // ── 3) 정상 응답 ──
  console.log('\n[3] 정상 응답 → 적용, 원본 보관');
  const orig = await P(() => JSON.parse(JSON.stringify({ need: plan.need, purpose: plan.purpose, goals: plan.goals, methods: plan.methods, effects: plan.effects })));
  const base = await P(() => aiDraft());
  queue.push(reply(Object.assign({}, base, { need: base.need + ' 이에 아이들이 책과 가까워지도록 돕습니다.' })));
  await page.click('#aiBtn'); await page.waitForSelector('#aiReview');
  c.eq(await P(() => plan.need), base.need + ' 이에 아이들이 책과 가까워지도록 돕습니다.', '필요성: 숫자가 그대로라 적용');
  c.eq(await P(() => plan.aiReport.fields.need.status), 'ok', '필요성 상태 = 적용');
  c.eq(await P(() => plan.aiOriginal.need), orig.need, '처음 원본을 따로 보관');
  const body = sent[0].body;
  c.ok(sent[0].headers['x-api-key'] === 'sk-ant-test-0123456789abcdef', '요청에 키가 들어감 (이 창의 키)');
  c.ok(!/"(logs|photos|evalr|participants)"/.test(JSON.stringify(body)), 'AI로 일지·사진·평가서는 보내지 않음');
  c.eq(body.output_config && body.output_config.format && body.output_config.format.type, 'json_schema', '답 모양을 JSON 형식으로 고정');
  if (outDir) await page.screenshot({ path: outDir + '/v32_ai_review.png', fullPage: false });
  // 목표 문장만 다듬은 답 (숫자 그대로) → 적용하되 근거(reason)는 남아야 함
  const g0 = await P(() => aiDraft());
  const reasons = await P(() => plan.goals.map(g => g.reason));
  g0.goals = g0.goals.map(g => ({ text: g.text.replace(/합니다\.$/, '하도록 돕습니다.'), measure: g.measure }));
  queue.push(reply(g0)); await page.click('#aiBtn'); await page.waitForTimeout(400);
  c.eq(await P(() => plan.aiReport.fields.goals.status), 'ok', '목표: 숫자 그대로 문장만 바뀌면 적용');
  c.eq(await P(() => plan.goals.map(g => g.reason)), reasons, '목표를 적용해도 숫자 근거(reason)는 그대로');
  c.eq(await P(() => plan.aiOriginal.goals.map(g => g.text)), orig.goals.map(g => g.text), '처음 원본의 목표는 그대로');

  // ── 4) 위험한 응답들 → 그 칸만 적용하지 않음 ──
  console.log('\n[4] 숫자·요청·빈칸 검사');
  const cur = await P(() => aiDraft());
  const bad = JSON.parse(JSON.stringify(cur));
  bad.goals[0].text = bad.goals[0].text.replace(/\d+/, m => String(+m + 2));          // 목표 숫자 바꿈
  bad.methods = cur.methods.split('\n').filter(l => !l.includes('도서관 견학')).join('\n') + '\n• 활동 뒤 소감을 나눕니다.'; // 요청 뺌
  bad.effects = cur.effects.concat(['참여 아동의 100%가 책을 좋아하게 됩니다.']);       // 없던 숫자
  bad.purpose = cur.purpose + ' 행복나눔재단과 함께합니다.';                           // 없던 기관
  bad.need = '';                                                                          // 빈칸
  queue.push(reply(bad));
  await page.click('#aiBtn'); await page.waitForTimeout(500);
  const st = await P(() => Object.fromEntries(AI_FIELDS.map(f => [f, plan.aiReport.fields[f].status])));
  c.eq(st, { need: 'ok', purpose: 'warn', goals: 'ok', methods: 'blocked', effects: 'blocked' }, '칸별 판정: 요청 빠짐·새 숫자는 막고, 새 기관 이름은 확인 필요 (필요성·목표는 앞에서 적용한 상태 그대로)');
  c.ok(await P(() => plan.aiReport.fields.goals.reasons.join(' ').includes('목표 1의 숫자가 바뀌었어요')), '목표: 이번 답(숫자 바뀜)은 막고 이유를 덧붙임');
  c.ok(await P(() => plan.aiReport.fields.need.reasons.join(' ').includes('다시 다듬은 답은 적용하지 않았어요: 빈 칸')), '필요성: 이번 답(빈칸)은 막고 이유를 덧붙임');
  c.eq(await P(() => AiGuard.check(aiSnapshot(plan), { need: '', purpose: plan.purpose, goals: plan.goals.map(g => ({ text: g.text, measure: g.measure })), methods: plan.methods, effects: lines(plan.effects) }, {}).fields.need.status), 'blocked', 'AiGuard: 빈칸 답은 blocked');
  c.eq(await P(() => plan.goals.map(g => g.text)), cur.goals.map(g => g.text), '목표 숫자가 바뀐 답은 적용하지 않음 (목표 그대로)');
  c.ok(await P(() => plan.methods.includes('도서관 견학')), '선생님 요청이 빠진 운영 방법은 적용하지 않음');
  c.ok(await P(() => plan.need.length > 0), '빈칸 답은 적용하지 않음');
  c.ok(await P(() => plan.purpose.includes('행복나눔재단')), '확인 필요(warn) 칸은 적용하고 표시');
  c.ok((await page.textContent('#aiReview')).includes('입력에 없던 기관 이름'), '이유를 화면에 보여 줌');
  c.ok((await bubble()).includes('일부만 다듬었어요'), '말풍선으로도 알려 줌');
  c.eq(await P(() => plan.aiOriginal.need), orig.need, '두 번 다듬어도 처음 원본은 그대로');

  // ── 5) 칸별 되돌리기 · 모두 되돌리기 ──
  console.log('\n[5] 되돌리기');
  await page.click('[data-act="aiRestore"][data-aif="purpose"]');
  c.eq(await P(() => plan.purpose), orig.purpose, '목적 칸만 처음 문장으로');
  c.ok(await P(() => plan.need !== plan.aiOriginal.need), '다른 칸(필요성)은 그대로 둠');
  await page.fill('[data-f="need"]', '선생님이 AI 뒤에 고친 문장입니다.'); await page.locator('[data-f="need"]').blur(); await page.waitForTimeout(200);
  await page.click('[data-act="undoAi"]');
  c.ok(await page.isVisible('#askDlg'), 'AI 뒤에 고친 칸이 있으면 되돌리기 전에 물어봄');
  await page.click('#askYes'); await page.waitForTimeout(200);
  const back = await P(() => ({ need: plan.need, purpose: plan.purpose, goals: plan.goals.map(g => g.text), methods: plan.methods, effects: plan.effects, left: !!plan.aiOriginal }));
  c.eq(back, { need: orig.need, purpose: orig.purpose, goals: orig.goals.map(g => g.text), methods: orig.methods, effects: orig.effects, left: false }, '모두 처음 문장으로 (5칸 전부)');

  // ── 6) 거절·오류 ──
  console.log('\n[6] 오류 응답');
  const before = await P(() => JSON.stringify({ n: plan.need, g: plan.goals }));
  const wrongCount = JSON.parse(JSON.stringify(cur)); wrongCount.goals.pop();
  const cases = [
    [reply(wrongCount), '목표 개수를 바꿔서', '목표 개수가 바뀐 답 → 전체 적용 안 함'],
    [reply('이건 JSON이 아니에요'), '읽지 못했어요', '고장 난 답'],
    [{ status: 401, body: '{}' }, 'API 키가 맞지 않아요', '401 키 오류'],
    [{ status: 429, body: '{}' }, '요청이 많아요', '429 요청 많음'],
    [{ abort: true }, '인터넷 연결', '인터넷 끊김'],
    [{ status: 200, body: JSON.stringify({ content: [], stop_reason: 'refusal' }) }, '처리하지 않았어요', 'AI가 거절']
  ];
  for (const [r, msg, label] of cases) {
    const n0 = sent.length;
    const seen = await expectingErrorsFrom('api.anthropic.com', async () => { queue.push(r); await page.click('#aiBtn'); await page.waitForTimeout(400); });
    c.eq(sent.length - n0, 1, label + ': 실제로 AI 요청이 1번 나감');
    c.ok((await bubble()).includes(msg), label + ' → 안내');
    if (seen.length) console.log('   (예상된 브라우저 오류 ' + seen.length + '개: ' + seen.map(t => t.slice(0, 70)).join(' | ') + ')');
  }
  c.eq(await P(() => JSON.stringify({ n: plan.need, g: plan.goals })), before, '오류가 나도 계획서는 그대로');

  // ── 7) 개인정보가 있으면 보내지 않음 ──
  console.log('\n[7] 보내기 전 개인정보 검사');
  const n0 = sent.length;
  await P(() => { input.memo = '보호자 연락처 010-1234-5678'; });
  await page.click('#aiBtn'); await page.waitForTimeout(300);
  c.eq(sent.length, n0, '전화번호가 있으면 AI로 요청하지 않음');
  c.ok((await bubble()).includes('AI로 보내지 않았어요'), '이유 안내');
  await P(() => { input.memo = ''; });

  // ── 8) 기억하기 · 지우기 · 예전 키 ──
  console.log('\n[8] 키 기억하기·지우기');
  await page.click('#aiSetBtn'); await page.check('#aiRemember'); await page.click('#aiSave');
  c.eq(await P(() => [sessionStorage.getItem('ps.aiKey.session'), JSON.parse(localStorage.getItem('ps.aiKey'))]), [null, 'sk-ant-test-0123456789abcdef'], "'이 컴퓨터에 기억하기' → localStorage");
  await page.click('#aiSetBtn'); await page.click('#aiClear');
  c.eq(await P(() => [sessionStorage.getItem('ps.aiKey.session'), localStorage.getItem('ps.aiKey')]), [null, null], '키 지우기 → 둘 다 지움');
  await page.click('#aiSetBtn'); await page.fill('#aiKey', 'sk-ant-test-0123456789abcdef'); await page.click('#aiSave');
  await P(() => CC.wipeLocal());
  c.eq(await P(() => sessionStorage.getItem('ps.aiKey.session')), null, "'기록 모두 지우기'는 이 창의 키도 지움");
  await browser.close();

  // 예전 버전에서 저장한 키(localStorage ps.aiKey)는 그대로 쓰임
  const o2 = await openPage(htmlPath, { init: `localStorage.setItem('ps.aiKey', JSON.stringify('sk-ant-old-0123456789abcdef'));` });
  c.eq(await o2.page.evaluate(() => [getKey(), keyRemembered()]), ['sk-ant-old-0123456789abcdef', true], '예전에 저장한 키는 그대로 읽음');
  await o2.browser.close();

  finish(c, [...errors, ...o2.errors]);
})();
