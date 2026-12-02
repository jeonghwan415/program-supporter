// GitHub Actions에서 테스트를 '끝까지 모두' 돌리고, 브라우저별 통과·실패·미실행을 표로 남겨요. (v3.2.1)
// 하나가 실패해도 다음 테스트를 계속 돌리고, 마지막에 실패가 하나라도 있으면 종료 코드 1(= 실패로 표시)이에요.
//   node tools/tests/run_ci.js --snapshots --v32      크롬: 예전 12개(스냅샷 비교) + 새 테스트
//   PW_BROWSER=firefox node tools/tests/run_ci.js --v32   파이어폭스: 새 테스트 (예전 12개는 크롬 전용이라 '실행 대상 아님')
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = __dirname, root = path.resolve(dir, '../..');
const browser = process.env.PW_BROWSER || 'chromium';
const wantSnap = process.argv.includes('--snapshots'), wantV32 = process.argv.includes('--v32');
fs.mkdirSync(path.join(root, '.cache/shots'), { recursive: true });
const rows = []; let failed = 0;
const grp = (t, s) => { console.log('::group::' + t); console.log(s); console.log('::endgroup::'); };

if (wantSnap) {
  const r = spawnSync(process.execPath, [path.join(dir, 'run_snapshots.js')], { encoding: 'utf8', timeout: 900000, env: process.env, cwd: root });
  const out = (r.stdout || '') + (r.stderr || ''); grp('예전 테스트 12개 (스냅샷 비교)', out);
  const m = out.match(/예전 테스트 (\d+)개: 같음 (\d+) · 다름 (\d+)(?: · 그중 파일 이름 미검증\(환경\) (\d+)개 테스트 (\d+)줄)?/);
  if (m) rows.push(['예전 테스트 (스냅샷 비교)', m[1], m[2], m[3], m[5] ? '파일 이름 ' + m[5] + '줄 미검증(환경)' : '0', r.status === 0 ? '통과' : '실패']);
  else rows.push(['예전 테스트 (스냅샷 비교)', '?', '?', '?', '중단됨', '실패']);
  if (r.status !== 0) failed++;
} else rows.push(['예전 테스트 12개', '12', '-', '-', '12 (크롬 전용, 실행 대상 아님)', '실행 안 함']);

if (wantV32) {
  for (const t of fs.readdirSync(dir).filter(f => /^test_v32_.*\.js$/.test(f)).sort()) {
    const r = spawnSync(process.execPath, [path.join(dir, t), path.join(root, 'index.html'), path.join(root, '.cache/shots')], { encoding: 'utf8', timeout: 600000, env: process.env, cwd: root });
    const out = (r.stdout || '') + (r.stderr || ''); grp(t + ' (' + browser + ')', out);
    const m = out.match(/검사 (\d+)개 중 실패 (\d+)개/);
    if (m) rows.push([t, m[1], String(+m[1] - +m[2]), m[2], '0', r.status === 0 ? '통과' : '실패']);
    else rows.push([t, '?', '?', '?', '중단됨 (끝까지 돌지 못함)', '실패']);
    if (r.status !== 0) failed++;
  }
}

const table = ['| 테스트 | 검사 수 | 통과(같음) | 실패(다름) | 미실행·미검증 | 결과 |', '|---|---|---|---|---|---|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
const head = '### 브라우저: ' + browser + ' — ' + (failed ? '실패 ' + failed + '개 묶음' : '모두 통과') + '\n\n';
console.log('\n' + head + table);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, head + table + '\n\n');
if (failed) process.exitCode = 1;
