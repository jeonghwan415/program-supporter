// 예전 테스트를 '스냅샷 비교'로 돌릴 때 쓰는 도구 (v3.2)
// node -r ./tools/tests/_fixed_clock.js test_xxx.js … 로 불러오면
// 브라우저 안 시계를 2026-12-02(수) 오전 10시(한국)부터 흐르게 맞춰서, 언제 돌려도 같은 날짜가 나와요.
const pw = require('playwright');
const FIXED = new Date('2026-12-02T10:00:00+09:00');
const launch = pw.chromium.launch.bind(pw.chromium);
async function fix(page) { try { await page.clock.install({ time: FIXED }); } catch (e) {} return page; }
function wrapContext(ctx) {
  const np = ctx.newPage.bind(ctx);
  ctx.newPage = async (...a) => fix(await np(...a));
  return ctx;
}
pw.chromium.launch = async (o = {}) => {
  if (process.env.PW_CHROME) o = Object.assign({ executablePath: process.env.PW_CHROME }, o);
  const b = await launch(o);
  const nc = b.newContext.bind(b), np = b.newPage.bind(b);
  b.newContext = async (...a) => wrapContext(await nc(...a));
  b.newPage = async (...a) => fix(await np(...a));
  return b;
};
