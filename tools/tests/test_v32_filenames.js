// v3.2.2 내려받는 파일 이름을 프로그램의 규칙대로 정확히 검사해요 (세 브라우저 모두)
// 사용: node tools/tests/test_v32_filenames.js index.html .cache/shots
//
// 기대하는 이름은 프로그램 함수를 부르지 않고, 아래에 규칙을 따로 적어서 만들어요(index.html의 a.download 줄과 같은 규칙).
//   계획서 제목에서 \ / : * ? " < > | 를 뺀 것 = T
//   워드      T_계획서.doc · T_일지.doc · T_평가서.doc · T_가정통신문.doc · T_아동자치회회의록.doc · T_아동평가회기록지.doc
//   한글      T_계획서·일지{회기}·평가서.hwpx      사진 묶음  T_{회기}회_사진.zip
//   백업      프로그램서포터_백업_{YYYYMMDD}.json     달력 알림  프로그램서포터_매달_백업알림.ics
//   보관함    넣은 파일의 원래 이름 그대로
//   센터 계정으로 바꿀 때 받는 '이 컴퓨터 기록'(프로그램서포터_이컴퓨터기록_YYYYMMDD.json)은 서버가 있어야 나와서 '미실행'
// 한글이 들어간 파일 이름을 'download'로 바꾸는 브라우저(Chrome for Testing 158 헤드리스 등)에서는
// 한글 이름 항목만 '미검증(환경)'으로 따로 세요. 통과로 세지 않아요.
const fs = require('fs'), path = require('path');
const { makeChecker, openPage, finish, canCheckDownloadNames } = require('./_check');
const [, , htmlPath, outDir] = process.argv;
const c = makeChecker();

(async () => {
  // v3.2.3 시계를 2026-12-02 10:00(한국)으로 고정하고, 날짜 기대값은 프로그램 함수(toISO) 없이 직접 적어요 (독립검증 5번)
  const { browser, page, errors } = await openPage(htmlPath, { clock: new Date('2026-12-02T10:00:00+09:00') });
  const namesOk = await canCheckDownloadNames(browser);
  console.log('이 브라우저가 한글 파일 이름을 그대로 주는지: ' + (namesOk ? '예 → 모두 정확히 비교' : '아니요 → 한글 이름 항목은 미검증(환경)'));
  const nonAscii = s => /[^\x20-\x7e]/.test(s);
  const check = (got, want, label) => {
    if (got === want) return c.ok(true, label + ' = ' + want);
    if (!namesOk && got === 'download' && nonAscii(want)) return c.unverified(label, '기대 ' + want + ', 이 브라우저가 이름을 download로 바꿈');
    c.ok(false, label + ' (기대: ' + want + ')', got);
  };
  const one = async (label, want, act) => { const [d] = await Promise.all([page.waitForEvent('download'), act()]); check(d.suggestedFilename(), want, label); };

  // 계획서 만들기 + 제목에 파일 이름에 못 쓰는 글자 넣기
  await page.click('[data-kw="독서"]'); await page.click('[data-grade="초3"]'); await page.click('#makeBtn');
  await page.waitForSelector('[data-f="title"]');
  await page.fill('[data-f="title"]', '책/읽기:"봄"*교실?<1>|\\'); await page.locator('[data-f="title"]').blur();
  const T = '책읽기봄교실1';
  c.eq(await page.evaluate(() => plan.title), '책/읽기:"봄"*교실?<1>|\\', '제목에 못 쓰는 글자를 넣은 그대로 저장됨 (파일 이름에서만 뺌)');
  await page.evaluate(() => go(3));

  // 1) 워드(.doc) — 탭마다
  console.log('\n[워드 .doc]');
  for (const [tab, name, proof] of [['plan', '계획서'], ['log', '일지'], ['eval', '평가서'], ['notice', '가정통신문'], ['proof', '아동자치회회의록', 'minutes'], ['proof', '아동평가회기록지', 'childeval']]) {
    await page.evaluate(([t, pr]) => { ui.tab = t; if (pr) ui.proof = pr; saveUi(); renderStep3(); }, [tab, proof]);
    await one('워드 ' + name, T + '_' + name + '.doc', () => page.click('#wordBtn'));
  }

  // 2) 한글(.hwpx) — 사진 없는 1회 일지
  console.log('\n[한글 .hwpx · 사진 .zip]');
  await page.evaluate(() => { ui.tab = 'log'; ui.log = 0; saveUi(); renderStep3(); });
  await one('한글 1회', T + '_계획서·일지1·평가서.hwpx', () => page.click('#hwpxBtn'));
  // 3) 사진이 있는 2회 일지 → '사진 따로 받기'면 .hwpx와 .zip 두 개
  const png = path.join(outDir || '.', 'fn_photo.png');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64'));
  await page.evaluate(() => { ui.log = 1; renderStep3(); });
  await page.setInputFiles('#photoIn', [png]); await page.waitForTimeout(500);
  if (await page.$eval('#mosDlg', d => d.open)) await page.click('#mosOk');
  await page.click('#hwpxBtn');
  await page.waitForSelector('#askDlg[open]');
  const got = []; const onDl = d => got.push(d.suggestedFilename()); page.on('download', onDl);
  await page.click('#askYes');
  for (let i = 0; i < 40 && got.length < 2; i++) await page.waitForTimeout(100);
  page.off('download', onDl);
  c.eq(got.length, 2, '사진 따로 받기: 파일 2개');
  check(got[0], T + '_계획서·일지2·평가서.hwpx', '한글 2회');
  check(got[1], T + '_2회_사진.zip', '사진 묶음 2회');

  // 4) 백업 · 달력 알림
  console.log('\n[백업 .json · 달력 .ics]');
  // 사람이 누르듯 화면의 단추를 눌러요(브라우저는 사람이 누르지 않은 다운로드가 여러 번 이어지면 막을 수 있어서)
  await page.evaluate(() => { store.set('lastBackup', Date.now() - 40 * 86400000); go(1); });
  await page.waitForSelector('#backupNudge [data-nudge="ics"]');
  await one('달력 알림', '프로그램서포터_매달_백업알림.ics', () => page.click('#backupNudge [data-nudge="ics"]'));
  const ymd = '20261202'; // 예전: page.evaluate(() => toISO(new Date())) — 검사할 함수로 기대값을 만들어서 그 함수가 틀려도 통과했음
  // v3.2.3 브라우저가 한글 이름을 'download'로 바꾸는 환경에서도 날짜를 확인할 수 있게, 프로그램이 링크에 붙인 이름(a.download)도 함께 봐요 (추가 검사)
  await page.evaluate(() => { const o = HTMLAnchorElement.prototype.click; window.__dlNames = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dlNames.push(this.download); return o.call(this); }; });
  await one('백업 파일', '프로그램서포터_백업_' + ymd + '.json', () => page.click('#backupBtn'));
  c.eq(await page.evaluate(() => window.__dlNames.slice(-1)[0]), '프로그램서포터_백업_' + ymd + '.json', '백업 파일: 프로그램이 정한 이름(날짜 20261202, 시계 고정)');
  await page.evaluate(() => go(3));

  // 5) 보관함 파일 열기 — 넣은 파일 이름 그대로 (영문 이름·한글 이름)
  console.log('\n[보관함 파일]');
  await page.evaluate(() => { ui.tab = 'proof'; ui.proof = 'minutes'; saveUi(); renderStep3(); });
  // 파일은 디스크 경로가 아니라 메모리로 넣어요: 언어 설정이 POSIX인 환경(Claude 작업 공간)에서는 한글 경로의 파일이 빠졌어요(2026-12-03 확인, 프로그램과 무관)
  const buf = fs.readFileSync(png);
  await page.setInputFiles('[data-fkind="minutes"]', [{ name: 'minutes.png', mimeType: 'image/png', buffer: buf }, { name: '회의록_사진.png', mimeType: 'image/png', buffer: buf }]);
  await page.waitForFunction(() => document.getElementById('bubble').textContent.includes('개를 보관했어요'), null, { timeout: 10000 }).catch(() => {}); // 두 파일을 차례로 저장할 때까지 기다림
  const names = await page.evaluate(() => (plan.files || []).map(f => f.name));
  for (const [i, n] of names.entries()) await one('보관함 ' + (i + 1), n, () => page.click('[data-fopen="' + i + '"]'));
  c.eq(names.slice().sort(), ['minutes.png', '회의록_사진.png'].sort(), '보관함에 두 파일이 원래 이름으로 들어감');

  // 6) 센터 계정으로 바꿀 때의 '이 컴퓨터 기록' 파일 — 서버 필요
  c.skipped('이 컴퓨터 기록 파일 (프로그램서포터_이컴퓨터기록_YYYYMMDD.json)', '센터 계정 서버에 들어갈 때만 만들어져서 서버 없이는 돌릴 수 없음');

  await browser.close();
  finish(c, errors);
})();
