// 예전 테스트 12개의 출력(화면에 찍는 값)을 저장해 둔 '스냅샷'과 비교해요. (v3.2)
// 예전 테스트는 값을 찍기만 하고 틀려도 실패하지 않았어요. 이제 출력이 달라지면 실패해요.
//
//   node tools/tests/run_snapshots.js            비교 (다르면 종료 코드 1, 다른 줄을 보여 줌)
//   node tools/tests/run_snapshots.js --update   일부러 바꾼 뒤 스냅샷 새로 저장 (바뀐 이유를 커밋 메시지에!)
//
// 시계는 2026-12-02 10:00(한국)으로 맞추고(_fixed_clock.js), 매번 바뀌는 사진 id만 가려요.
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = __dirname, snapDir = path.join(dir, 'snapshots');
const update = process.argv.includes('--update');
const html = path.resolve(dir, '../../index.html');
const shots = path.resolve(dir, '../../.cache/shots');
fs.mkdirSync(snapDir, { recursive: true }); fs.mkdirSync(shots, { recursive: true });

const tests = fs.readdirSync(dir).filter(f => /^test_v(2\d|30|31)_.*\.js$/.test(f)).sort();
const norm = s => s
  .replace(/idb:[a-z0-9]+/g, 'idb:<id>')
  .replace(/"(p|id)[a-z0-9]{8,}"/g, '"<id>"')
  .split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l && !/^\(node:\d+\)|--trace-warnings/.test(l)).join('\n') + '\n';
let bad = 0;
for (const t of tests) {
  const r = spawnSync(process.execPath, ['-r', path.join(dir, '_fixed_clock.js'), path.join(dir, t), html, shots], { encoding: 'utf8', timeout: 240000, env: process.env });
  const out = norm((r.stdout || '') + (r.stderr || ''));
  const snap = path.join(snapDir, t.replace(/\.js$/, '.txt'));
  if (update || !fs.existsSync(snap)) { fs.writeFileSync(snap, out); console.log('저장  ' + t); continue; }
  const want = fs.readFileSync(snap, 'utf8');
  if (want === out && r.status === 0) { console.log('같음  ' + t); continue; }
  bad++;
  console.log('다름  ' + t + (r.status ? ' (종료 코드 ' + r.status + ')' : ''));
  const a = want.split('\n'), b = out.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { console.log('   스냅샷: ' + (a[i] ?? '(없음)')); console.log('   지금  : ' + (b[i] ?? '(없음)')); }
}
console.log(update ? '스냅샷을 새로 저장했어요.' : (bad ? 'ERRORS: 스냅샷과 다른 테스트 ' + bad + '개' : 'ERRORS: none'));
if (bad) process.exitCode = 1;
