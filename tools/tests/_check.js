// 테스트 공통 도구 (v3.2): 값이 기대와 다르면 ✗로 표시하고 종료 코드 1
// 예전 테스트는 콘솔 오류만 보고 '통과'했어요. v3.2부터는 값도 검사해요.
const pw = require('playwright');
const path = require('path');
// PW_BROWSER=firefox|webkit 이면 그 브라우저로 (GitHub Actions의 브라우저 호환성 검사용)
const browserName = process.env.PW_BROWSER || 'chromium';
const chromium = { launch: (o = {}) => pw[browserName].launch(Object.assign(browserName === 'chromium' && process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}, o)) };

function makeChecker() {
  const fails = [];
  let n = 0;
  function ok(cond, label, detail) {
    n++;
    if (cond) console.log('✓ ' + label);
    else { console.log('✗ ' + label + (detail !== undefined ? '  → 실제: ' + JSON.stringify(detail) : '')); fails.push(label); }
  }
  function eq(actual, expected, label) {
    const same = JSON.stringify(actual) === JSON.stringify(expected);
    ok(same, label, same ? undefined : { 기대: expected, 실제: actual });
  }
  // v3.2.2 확인하지 못한 것은 통과로 세지 않고 따로 셈: 미검증(환경 때문에 확인 불가) / 미실행(서버 등이 없어 돌리지 못함)
  const unver = [], notRun = [];
  function unverified(label, why) { unver.push(label); console.log('- ' + label + ' — 미검증(환경)' + (why ? ': ' + why : '')); }
  function skipped(label, why) { notRun.push(label); console.log('- ' + label + ' — 미실행' + (why ? ': ' + why : '')); }
  return { ok, eq, fails, count: () => n, unverified, skipped, unver, notRun };
}

// 페이지 열기: 콘솔 오류·페이지 오류를 모아 둠. 사용 안내(투어)는 미리 꺼 둠
async function openPage(htmlPath, opts = {}) {
  const browser = opts.browser || await chromium.launch();
  // v3.2.3 opts.clock(Date)를 주면 브라우저 시계를 그 시각(한국 시간대)으로 고정 → 날짜가 들어간 기대값을 프로그램 함수 없이 직접 적을 수 있음
  const ctx = await browser.newContext(Object.assign({ viewport: opts.viewport || { width: 1200, height: 900 }, acceptDownloads: true }, opts.clock ? { timezoneId: 'Asia/Seoul' } : {}));
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  if (opts.clock) await page.clock.install({ time: opts.clock });
  const errors = [];
  // v3.2.1 '예상된 오류 구간': 테스트가 일부러 요청을 실패시키는 동안(expect.on)에만,
  // 그 요청 주소(expect.url)에서 생긴 콘솔 오류를 따로 모아 둠. 그 밖의 오류·페이지 오류는 그대로 실패.
  // 브라우저마다 문구가 달라서(크롬 'Failed to load resource', 파이어폭스 'Cross-Origin Request Blocked') 문구가 아니라 주소로 가려요.
  const expect = { on: false, url: '', seen: [] };
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (expect.on && expect.url && (m.text().includes(expect.url) || loc.includes(expect.url))) { expect.seen.push(m.text()); return; }
    if ((opts.allowConsole || []).some(r => r.test(m.text()))) return;
    errors.push('console: ' + m.text());
  });
  page.on('dialog', d => { errors.push('브라우저 기본 창이 떴어요: ' + d.message()); d.dismiss(); });
  const url = 'file://' + path.resolve(htmlPath) + (opts.query === undefined ? '?full' : opts.query);
  await page.goto(url);
  // 일부러 실패시키는 동작(fn)을 하는 동안만 그 주소의 콘솔 오류를 '예상된 오류'로 모음 → 모은 문구 목록을 돌려줌
  async function expectingErrorsFrom(urlPart, fn) {
    expect.on = true; expect.url = urlPart; expect.seen = [];
    try { await fn(); } finally { expect.on = false; }
    return expect.seen.slice();
  }
  return { browser, ctx, page, errors, url, expectingErrorsFrom };
}

// v3.2.1 이 브라우저가 내려받은 파일의 이름을 그대로 알려 주는지 확인 (이름을 아는 파일을 한 번 내려받아 봄)
// 일부 헤드리스 크롬(Claude 작업 공간의 Chrome for Testing 158 등)은 한글이 들어간 다운로드 이름을 'download'로 바꿔서(영문 이름은 그대로), 그 환경에서는 한글 파일명을 검증할 수 없어요.
async function canCheckDownloadNames(browser) {
  const ctx = await browser.newContext({ acceptDownloads: true });
  try {
    const p = await ctx.newPage();
    await p.setContent('<a id="probe" download="probe_파일명.json" href="data:application/json,%7B%7D">probe</a>');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#probe')]);
    return d.suggestedFilename() === 'probe_파일명.json';
  } finally { await ctx.close(); }
}

function finish(c, errors) {
  const extra = (c.unver && c.unver.length ? ' · 미검증(환경) ' + c.unver.length + '개' : '') + (c.notRun && c.notRun.length ? ' · 미실행 ' + c.notRun.length + '개' : '');
  console.log('브라우저: ' + browserName + ' · 검사 ' + c.count() + '개 중 실패 ' + c.fails.length + '개' + extra + (extra ? ' (미검증·미실행은 통과로 세지 않음)' : ''));
  console.log('ERRORS:', errors.length || c.fails.length ? [...errors, ...c.fails.map(f => '실패: ' + f)] : 'none');
  if (errors.length || c.fails.length) process.exitCode = 1;
}

module.exports = { makeChecker, openPage, finish, canCheckDownloadNames, browserName, launch: o => chromium.launch(o) };
