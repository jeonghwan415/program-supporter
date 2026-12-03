# 브라우저 자동 테스트

## v3.2부터 이렇게 돌려요

```
npm install --no-save playwright && npx playwright install chromium   # 처음 한 번
node tools/tests/run_ci.js --snapshots --v32                           # v3.2.1: 아래를 모두 끝까지 돌리고 통과·실패·미실행 표로 (GitHub Actions도 이것)
node tools/tests/run_snapshots.js                                      # 아래 예전 테스트 12개를 한 번에, 개선 전 출력(snapshots/)과 비교
node tools/tests/test_v32_regression.js index.html .cache/shots        # 계산 값 · 옛 저장 자료 4종 · 예외 상황 (45개)
node tools/tests/test_v32_ai.js index.html .cache/shots                # AI 안전장치, 가짜 AI 응답 (52개) — 진짜 API는 부르지 않음
node tools/tests/test_v32_ui.js index.html .cache/shots                # 진행 상태 · 휴대폰 설정 · 가로 넘침 · 글씨 크기 (24개)
```

| 파일 | 하는 일 |
|---|---|
| `_check.js` | 값 검사 도구. 기대와 다르면 ✗ + 종료 코드 1. `PW_BROWSER=firefox|webkit`이면 그 브라우저로. `canCheckDownloadNames()`: 이 브라우저가 파일 이름을 그대로 주는지, `expectingErrorsFrom(주소, 동작)`: 일부러 실패시키는 동안 그 주소에서 생긴 콘솔 오류만 따로 모음(그 밖의 오류는 실패) |
| `_fixed_clock.js` | 브라우저 시계를 2026-12-02 10:00(한국)으로 맞춰서 날마다 같은 출력 |
| `run_snapshots.js` | 예전 테스트 12개 출력 ↔ `snapshots/*.txt`. 화면 문구를 **일부러** 바꿨으면 `--update --reason "바꾼 이유"`(이유가 없으면 저장하지 않음, `snapshots/CHANGELOG.md`에 기록) 후 커밋 메시지에도 이유. (v3.2.3) 스냅샷 파일이 없으면 **'없음'으로 실패**해요(예전에는 몰래 만들고 통과). 스냅샷에는 **실제 파일 이름**이 있어요. 한글이 들어간 파일 이름을 `download`로 바꾸는 브라우저(Claude 작업 공간의 Chrome for Testing 158 등, 영문 이름은 그대로)에서는 그 줄만 '미검증(환경)'으로 따로 세요. 결과는 테스트 단위(완전 일치·부분 확인·다름)와 세부 줄 단위로 따로 나오고, 부분 확인·미검증은 통과로 세지 않아요 |
| `test_v32_filenames.js` | 내려받는 파일 이름을 프로그램 규칙과 글자 하나까지 비교 (워드 6종·한글 2종·사진 묶음·달력 알림·백업·보관함). 이름을 바꾸는 환경에서는 '미검증(환경)', 센터 서버가 있어야 하는 '이 컴퓨터 기록' 파일은 '미실행'으로 따로 셈 |
| `run_ci.js` | 테스트를 끝까지 모두 돌리고, 실패가 하나라도 있으면 종료 코드 1. 브라우저별 통과·실패·미실행 표를 GitHub Summary에 남김 |
| `fixtures/legacy_*.json` | 실제 옛 버전(v2.2·v2.8·v3.0·v3.1)으로 만든 저장 견본. 다시 만들기: `fixtures/make_fixtures.js` |

결과 기록은 [docs/15_테스트결과.md](../../docs/15_테스트결과.md) — **실제로 돌린 것만** 적어요.

## 예전 설명 (v3.1까지)

프로그램을 고친 뒤 화면 흐름이 깨지지 않았는지 확인하는 스크립트예요. (Claude가 쓴 테스트)

```
npm install playwright        # 처음 한 번 (브라우저: npx playwright install chromium)
mkdir -p .cache/shots
node tools/tests/test_v21_basic.js index.html .cache/shots
node tools/tests/test_v22_evaluation_notice.js index.html .cache/shots
node tools/tests/test_v23_sessions_plans_nav.js index.html .cache/shots
node tools/tests/test_v24_photos_holidays_layout.js index.html .cache/shots
node tools/tests/test_v25_time_offdays_byeol.js index.html .cache/shots
node tools/tests/test_v25_hwpx.js index.html .cache/shots
node tools/tests/test_v26_feedback.js index.html .cache/shots
node tools/tests/test_v27_holidays_proof_backup.js index.html .cache/shots
node tools/tests/test_v29_center_questions.js index.html .cache/shots
node tools/tests/test_v30_simple_mode.js index.html .cache/shots
```

| 파일 | 확인하는 것 |
|---|---|
| `test_v21_basic.js` | 1~3단계 전체, 문장 도우미 넣기·빼기, 점검 '고치러 가기', 새 키워드, 저장 복원 |
| `test_v22_evaluation_notice.js` | 평가 지표 경고, 서류 근거 문장, 가정통신문·회신서, 워드 저장, 지우기 |
| `test_v23_sessions_plans_nav.js` | 교육 10회기, '10회기로 맞추기', 목차·접기, 여러 프로그램, 백업·복원, 옛 저장 옮기기 |
| `test_v25_time_offdays_byeol.js` | 시간 4개·직접 입력, 센터 쉬는 날, 2028년 안내, 별이 확인 창(Esc·계속), 새 별이 표정, 다크 모드, 키보드 포커스, 브라우저 기본 창 0개 |
| `test_v27_holidays_proof_backup.js` | 공휴일 자동 계산 = 2026·2027 발표, 우리 센터 문장 비율·초안 표시·센터별 제목, 증빙 기록지·보관함, 한글 저장 사진 안내·zip, 백업 알림·.ics, 평가 안내 자료 |
| `test_v30_simple_mode.js` | 간단 모드(처음 열면 켜짐, 숨긴 칸·점검·목차, 전환·저장), 인쇄 전 확인과 '고치러 가기', 희망이음 항목 복사, 내 프로그램 현황판. **다른 테스트는 모두 주소 끝 `?full`(모든 기능)로 열어요** |
| `test_v29_center_questions.js` | 키워드 22개·'AI 교육', 우리 센터 질문 → 필요성·운영 방법·목표·마지막 회기·기대효과가 센터마다 달라짐, 회기 수 바꿔도 마지막 회기 유지, 새로고침 후 답 유지 |
| `test_v26_feedback.js` | 평가서 아동 의견·환류 문장·환류 점검, 출석률 계산, 다음 해 '작년 평가 불러오기', 계획서 환류 문장 |
| `test_v25_hwpx.js` | 한글(.hwpx) 저장 파일 받기 (zip·XML 검사는 `unzip -t`로) |
| `test_v24_photos_holidays_layout.js` | 사진 IndexedDB·새로고침 복원, 공휴일 건너뛰기, AI 부탁 글 복사, 지표 카드 접기, 3단계 나란히, 아래 알림, 덮어쓰기 확인, 탭 두 개 경고, 목록 더 보기, 14px 미만 글씨 |

마지막 줄이 `ERRORS: none`이면 콘솔 오류가 없다는 뜻이에요. 오류가 있으면 종료 코드 1 — GitHub에 올리면 `.github/workflows/tests.yml`이 4종을 자동으로 돌려요. 화면 캡처는 두 번째 인자 폴더에 저장돼요.
