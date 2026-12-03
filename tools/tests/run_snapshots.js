// 예전 테스트 12개의 출력(화면에 찍는 값)을 저장해 둔 '스냅샷'과 비교해요. (v3.2, v3.2.1 고침)
// 예전 테스트는 값을 찍기만 하고 틀려도 실패하지 않았어요. 이제 출력이 달라지면 실패해요.
//
//   node tools/tests/run_snapshots.js            비교 (다르면 종료 코드 1, 다른 줄을 보여 줌)
//   node tools/tests/run_snapshots.js --update --reason "바꾼 이유"   일부러 바꾼 뒤 스냅샷 새로 저장
//        (v3.2.3) 이유가 없으면 저장하지 않아요. 이유·바뀐 파일은 snapshots/CHANGELOG.md에 남아요. 커밋 메시지에도 적어 주세요.
//   (v3.2.3) 스냅샷 파일이 없으면 '없음'으로 실패해요. 일반 비교에서 새로 만들지 않아요(예전에는 몰래 만들고 통과했어요).
//
// 시계는 2026-12-02 10:00(한국)으로 맞추고(_fixed_clock.js), 매번 바뀌는 사진 id만 가려요.
//
// v3.2.1 파일 이름: 스냅샷에는 실제 파일 이름이 들어 있어요(예: 프로그램서포터_백업_20261202.json).
//   - 먼저 이 브라우저가 내려받은 파일 이름을 그대로 알려 주는지 확인해요(canCheckDownloadNames).
//   - 알려 주면: 파일 이름도 글자 하나까지 그대로 비교해요.
//   - 한글이 들어간 파일 이름을 'download'로 바꾸는 브라우저면(Claude 작업 공간의 Chrome for Testing 158 등, 영문 이름은 그대로 줌): 파일 이름 줄만 '미검증(환경)'으로 따로 세요.
//     통과로 세지 않고, 그 밖의 줄은 그대로 비교해요. 이름이 'download'가 아닌 다른 이름으로 다르면 그대로 '다름'이에요.
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const pw = require('playwright');
const { canCheckDownloadNames } = require('./_check');
const dir = __dirname, snapDir = path.join(dir, 'snapshots');
const update = process.argv.includes('--update');
const ri = process.argv.indexOf('--reason'), reason = ri > 0 ? String(process.argv[ri + 1] || '').trim() : '';
if (update && !reason) { console.log('ERRORS: --update에는 --reason "바꾼 이유"가 필요해요 (스냅샷을 바꾸는 근거를 남기기 위해)'); process.exit(1); }
const html = path.resolve(dir, '../../index.html');
const shots = path.resolve(dir, '../../.cache/shots');
fs.mkdirSync(snapDir, { recursive: true }); fs.mkdirSync(shots, { recursive: true });

const tests = fs.readdirSync(dir).filter(f => /^test_v(2\d|30|31)_.*\.js$/.test(f)).sort();
const norm = s => s
  .replace(/idb:[a-z0-9]+/g, 'idb:<id>')
  .replace(/"(p|id)[a-z0-9]{8,}"/g, '"<id>"')
  .split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l && !/^\(node:\d+\)|--trace-warnings/.test(l)).join('\n') + '\n';

const EXT = /\.(doc|hwpx|json|zip|ics|pdf)$/;
// 이 환경에서 확인할 수 없는 '파일 이름 줄'인지: 앞부분은 같고, 스냅샷은 진짜 파일 이름, 지금은 'download' 또는 '미검증(환경)'
function unverifiableName(want, got) {
  if (want === undefined || got === undefined) return false;
  for (const sep of [': ', '→ ']) {
    const i = got.lastIndexOf(sep), j = want.lastIndexOf(sep);
    if (i > 0 && i === j && got.slice(0, i) === want.slice(0, j) && got.slice(i + sep.length) === 'download' && EXT.test(want.slice(j + sep.length))) return true;
  }
  if (/^- /.test(got) && got.includes('미검증(환경)') && /^✓ /.test(want)) {
    const g = got.slice(2).split('→')[0], w = want.slice(2).split('→')[0];
    if (g === w && EXT.test(want.slice(want.lastIndexOf('→ ') + 2))) return true;
  }
  return false;
}

(async () => {
  const b = await pw.chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
  const namesOk = await canCheckDownloadNames(b); await b.close();
  console.log('이 브라우저에서 파일 이름 확인: ' + (namesOk ? '가능 → 파일 이름도 그대로 비교' : '불가 → 파일 이름 줄은 미검증(환경)으로 따로 셈'));
  let bad = 0, same = 0, unverTests = 0, unverLines = 0, totalLines = 0, sameLines = 0, diffLines = 0, missing = 0;
  const updated = [];
  for (const t of tests) {
    const r = spawnSync(process.execPath, ['-r', path.join(dir, '_fixed_clock.js'), path.join(dir, t), html, shots], { encoding: 'utf8', timeout: 240000, env: process.env });
    const out = norm((r.stdout || '') + (r.stderr || ''));
    const snap = path.join(snapDir, t.replace(/\.js$/, '.txt'));
    if (update) {
      const old = fs.existsSync(snap) ? fs.readFileSync(snap, 'utf8') : null;
      if (old !== out) { fs.writeFileSync(snap, out); updated.push(t + (old === null ? ' (새로 만듦)' : '')); console.log('저장  ' + t); } else console.log('그대로  ' + t);
      continue;
    }
    if (!fs.existsSync(snap)) { missing++; console.log('없음  ' + t + '  (스냅샷 파일이 없어요. 비교할 기준이 없어서 실패로 셈. 만들려면 --update --reason)'); continue; }
    const want = fs.readFileSync(snap, 'utf8').split('\n'), got = out.split('\n');
    const diffs = [], unver = [];
    const nLines = want.filter(Boolean).length; totalLines += nLines;
    for (let i = 0; i < Math.max(want.length, got.length); i++) {
      if (want[i] === got[i]) continue;
      if (!namesOk && unverifiableName(want[i], got[i])) unver.push(i); else diffs.push(i);
    }
    diffLines += diffs.length; unverLines += unver.length; sameLines += nLines - diffs.length - unver.length;
    // v3.2.2 테스트 단위: 미검증 줄이 하나라도 있으면 '같음'이 아니라 '부분 확인'으로 세요 (통과로 세지 않음)
    if (!diffs.length && r.status === 0) {
      if (unver.length) { unverTests++; console.log('부분  ' + t + '  (같음 ' + (nLines - unver.length) + '줄 · 파일 이름 ' + unver.length + '줄 미검증(환경): ' + unver.map(i => want[i].slice(0, 60)).join(' | ') + ')'); }
      else { same++; console.log('같음  ' + t); }
      continue;
    }
    bad++;
    console.log('다름  ' + t + (r.status ? ' (종료 코드 ' + r.status + ')' : ''));
    diffs.forEach(i => { console.log('   스냅샷: ' + (want[i] ?? '(없음)')); console.log('   지금  : ' + (got[i] ?? '(없음)')); });
  }
  if (update) {
    if (updated.length) fs.appendFileSync(path.join(snapDir, 'CHANGELOG.md'), '\n## ' + new Date().toISOString().slice(0, 10) + '\n- 이유: ' + reason + '\n- 바뀐 스냅샷: ' + updated.join(', ') + '\n');
    console.log(updated.length ? '스냅샷 ' + updated.length + '개를 저장했어요. 이유는 snapshots/CHANGELOG.md에 남겼어요.' : '바뀐 스냅샷이 없어요.'); return;
  }
  // v3.2.3 집계 누락 확인: 테스트 수 = 완전 일치 + 부분 확인 + 다름 + 없음
  const counted = same + unverTests + bad + missing;
  if (counted !== tests.length) { bad++; console.log('집계 오류: 테스트 ' + tests.length + '개 중 ' + counted + '개만 셌어요'); }
  console.log('예전 테스트 ' + tests.length + '개(테스트 단위): 완전 일치 ' + same + ' · 부분 확인 ' + unverTests + ' · 다름 ' + bad + ' · 없음 ' + missing);
  console.log('세부 줄 단위: ' + totalLines + '줄 중 같음 ' + sameLines + ' · 미검증(환경) ' + unverLines + ' · 다름 ' + diffLines + ' (미검증은 통과로 세지 않음)');
  console.log(bad || missing ? 'ERRORS: ' + [bad ? '스냅샷과 다른 테스트 ' + bad + '개' : '', missing ? '스냅샷 없는 테스트 ' + missing + '개' : ''].filter(Boolean).join(' · ') : 'ERRORS: none' + (unverLines ? ' (단, 파일 이름 ' + unverLines + '줄은 이 환경에서 확인하지 못함)' : ''));
  if (bad || missing) process.exitCode = 1;
})();
