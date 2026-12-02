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
  return { ok, eq, fails, count: () => n };
}

// 페이지 열기: 콘솔 오류·페이지 오류를 모아 둠. 사용 안내(투어)는 미리 꺼 둠
async function openPage(htmlPath, opts = {}) {
  const browser = opts.browser || await chromium.launch();
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1200, height: 900 }, acceptDownloads: true });
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !(opts.allowConsole || []).some(r => r.test(m.text()))) errors.push('console: ' + m.text()); });
  page.on('dialog', d => { errors.push('브라우저 기본 창이 떴어요: ' + d.message()); d.dismiss(); });
  const url = 'file://' + path.resolve(htmlPath) + (opts.query === undefined ? '?full' : opts.query);
  await page.goto(url);
  return { browser, ctx, page, errors, url };
}

function finish(c, errors) {
  console.log('브라우저: ' + browserName + ' · 검사 ' + c.count() + '개 중 실패 ' + c.fails.length + '개');
  console.log('ERRORS:', errors.length || c.fails.length ? [...errors, ...c.fails.map(f => '실패: ' + f)] : 'none');
  if (errors.length || c.fails.length) process.exitCode = 1;
}

module.exports = { makeChecker, openPage, finish };
