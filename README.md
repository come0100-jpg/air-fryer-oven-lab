# Air Fryer, Oven & Microwave Converter Lab — 에어프라이어·오븐·전자레인지 변환 계산기 (유틸리티 16호)

오븐 레시피를 에어프라이어 시간·온도로(그리고 그 반대로) 바꾸고, 전자레인지 와트에 맞춰 조리시간을 다시 계산하며, 20가지 식재료의 에어프라이어·오븐·전자레인지 조리시간과 USDA 안전 내부온도를 확인하고, 최대 3개의 주방 타이머(중간 흔들기 알림·Web Audio 비프음)를 쓸 수 있는 무료 정적 웹앱(PWA)입니다. 모든 계산과 타이머는 브라우저 안에서만 실행되며 입력값은 어디에도 전송되지 않습니다.

- 라이브: https://come0100-jpg.github.io/air-fryer-oven-lab/
- 저장소: https://github.com/come0100-jpg/air-fryer-oven-lab (공개, `main` 브랜치 `/(root)` GitHub Pages)
- 최종 자산 버전 `?v=20261229d`, Service Worker `afm-v4` (커밋 `95f41fd`, 이후 문서·증빙 커밋)
- Python 교차 검산 스크립트: `verify_calculations.py` (**197/197 통과**), 결과 JSON: `evidence/verification-results.json`
- 라이브 JS–Python 대조: `window.AFM` 훅으로 에어프라이어 18케이스 + 전자레인지 14케이스 = **32/32 일치** (증빙 입력 `evidence/live-compare-inputs.json`), 페이지 오류 `window.__afmErrors` 0건

## 탭 구성

| # | 탭 | 해시 | 내용 |
|---|---|---|---|
| 01 | 오븐 ↔ 에어프라이어 | `#airfryer` | 변환 방향 4종(일반 오븐 → 에어프라이어, 컨벡션 오븐 → 에어프라이어, 에어프라이어 → 일반 오븐, 에어프라이어 → 컨벡션 오븐), 입력 온도 단위 °C/°F 토글, 레시피 온도·시간, **재료 유형 보정**(육류·가금류 / 냉동 간편식 +10% / 채소 −10% / 베이킹 추가 −10°C·+10%), **바스켓 크기·겹침**(한 층 ×1.00 / 절반·약간 겹침 ×1.10 / 가득·쌓임 ×1.25), 결과: 변환 온도(°C·°F 동시)+권장 범위, 변환 시간+시간 범위, 단축/늘어난 시간·%, **흔들기·뒤집기(베이킹은 2/3 회전, 오븐은 트레이 회전) 시점**, 계산 과정(원본 설정·온도 변화·시간 배율·재료 보정·바스켓 보정·최종 설정), 상황별 팁, 타이머로 보내기·결과 복사 |
| 02 | 전자레인지 와트 | `#microwave` | 레시피 기준 와트(500~1200W·직접 입력) → 내 전자레인지 와트(직접 입력·빠른 선택 600/700/800/1000/1200W), 레시피 시간(분·초), 같은 에너지 공식 `t₂ = t₁ × W₁ ÷ W₂`로 재계산, **90% 시점 먼저 확인 시간**, 중간에 젓기 시점, 레시피 에너지(J), 출력 비율, 계산식·안전 확인 순서. 프리셋 6종(계란찜 700W 3:00 → 1000W 2:06, 간장버터밥, 냉동밥, 통감자, 우유 데우기, 팝콘) |
| 03 | 조리시간 치트시트 | `#guides` | 20종 식재료(냉동 5·육류·생선 6·채소 5·간편식 4): 에어프라이어 온도(°C/°F)·시간, 오븐 온도·시간, 전자레인지(해당 2종은 700W/1000W 시간), **USDA 안전 내부온도(°C/°F)**, 팁. 이름 검색(한/영) + 분류 필터, 개별 카드에서 **⏱ 타이머**(에어프라이어 시간 중간값) 또는 **→ 전자레인지**(프리셋 채우기) |
| 04 | 타이머 | `#timer` | 최대 **3개 동시** 타이머 카드, 이름·분·초 입력, 빠른 선택 5/10/15/20분, 절반 시점 흔들기·뒤집기 알림(회전·젓기 변형), 시작/일시정지/초기화/삭제, 진행 바+중간 표시, 완료·중간 시 **Web Audio API 비프음 + 화면 상단 고정 배너**(무음 대비), 탭 제목에 가장 가까운 남은 시간 표시. 변환 결과·치트시트에서 **타이머로 보내기** 한 번으로 추가 |

해시 딥링크 `#airfryer`, `#microwave`, `#guides`, `#timer`, `?lang=ko` / `?lang=en`(URL 파라미터가 `localStorage` 저장값보다 우선, **기본 EN**), `?unit=C|F`(첫 방문 기본값: 한국어 → °C, English → °F), `?tab=...`을 지원합니다. 첫 방문 기본 예시: °C 200 · 25분(EN °F 400 · 25분).

## 변환 규칙과 근거

에어프라이어 변환에는 공식 표준이 없어 널리 쓰이는 공기 순환·소용량 가열 특성을 반영한 출발점 규칙을 명시적으로 고정하고 화면·FAQ·약관에 근거를 밝혔습니다(모두 실제 공식 기준이 아님을 표기).

| 방향 | 온도 변화(기준, 범위) | 시간 배율(기준, 범위) |
|---|---|---|
| 일반 오븐 → 에어프라이어 | −15°C (−20 ~ −15°C) | × 0.80 (× 0.75–0.85) |
| 컨벡션 오븐 → 에어프라이어 | −10°C (−15 ~ −10°C) | × 0.85 (× 0.80–0.90) |
| 에어프라이어 → 일반 오븐 | +15°C (+15 ~ +20°C) | × 1.25 (× 1.176–1.333) |
| 에어프라이어 → 컨벡션 오븐 | +10°C (+10 ~ +15°C) | × 1.176 (× 1.111–1.25) |

- 반대 방향 시간 배율은 정방향의 정확한 역수라 왕복 변환하면 원래 시간으로 돌아옵니다(200°C 25분 ↔ 185°C 20:00 등).
- 온도는 °C로 계산한 뒤 표시할 때 **5 단위 반올림**(°C·°F 모두): 200°C −15 = 185°C = 365°F; 400°F(204.4°C) −15 = 189.4°C → 190°C / 375°F(미국식 “−25°F”와 일치).
- **재료 보정**(에어프라이어로 바꿀 때만): 육류·가금류 ×1.00, 냉동 간편식 ×1.10, 채소 ×0.90, 베이킹 추가 −10°C·×1.10.
- **바스켓·겹침**(에어프라이어로 바꿀 때만): 한 층 ×1.00, 절반·약간 겹침 ×1.10, 가득·쌓임 ×1.25(화면 팁: 쌓여 있으면 나눠 굽기 권장).
- 흔들기·뒤집기 시점: 기본 50%, 베이킹 2/3, 오븐 방향은 트레이 50% 회전.
- **전자레인지**: `t₂ = round(t₁ × W₁ ÷ W₂)`(최소 1초), 90% 시점 `round(t₂ × 0.9)`, 중간 젓기 `round(t₂ × 0.5)`, 에너지 `W₁ × t₁`(J).
- **안전 내부온도(USDA FSIS)**: 가금류 74°C/165°F, 신선 돼지고기·생선·스테이크 63°C/145°F(3분 휴지), 다진 고기 71°C/160°F, 달걀 요리 71°C/160°F, 재가열·속 든 냉동 가금류 74°C/165°F. 기준이 없는 감자튀김·채소는 “—”.

### Python 교차 검산 요약 (`verify_calculations.py`, 197/197 통과 — JS와 독립 구현)

- 일반 오븐 200°C 25분 → 에어프라이어(육류·한 층): **185°C / 365°F**(권장 180~185°C / 355~365°F), **20:00**(범위 18:45–21:15), 5:00 단축(−20%), 흔들기 10:00.
- 냉동: 22:00(범위 20:38–23:23, 3:00 단축) / 채소: 18:00 / 베이킹(180°C 30분): 155°C·310°F, 26:24, 17:36 회전(2/3).
- 컨벡션 200°C 25분: 190°C / 375°F, 21:15(범위 20:00–22:30). 에어프라이어 185°C 20분 → 오븐: 200°C / 390°F, 25:00(+25%).
- °F 입력 400°F 30분: 190°C / 375°F, 24:00, 12:00 흔들기. °F 베이킹 350°F 30분: 150°C / 305°F, 26:24.
- 바스켓 가득+냉동 200°C 25분: 27:30(+10%). 반올림 경계 190°C→175°C/345°F. 왕복 변환 200°C 25분·컨벡션 200°C 25분 모두 원값 복귀. 잘못된 입력(0 이하)은 빈 결과.
- 전자레인지: **700W 3:00 → 1000W 2:06**(90% 1:53, 젓기 1:03, 에너지 126,000J, 비율 1.43×), 500W 5:00 → 1200W 2:05, 1000W 2:00 → 700W 2:51, 같은 와트 유지, 800W 45초 → 1000W 36초, 팝콘 1000W 2:30 → 700W 3:34, 최소 1초 클램프, 0 와트/0초는 빈 결과.
- 프리셋 6종 1000W 환산(계란찜 2:06, 간장버터밥 1:24, 냉동밥 1:45, 통감자 2:48, 우유 1:03, 팝콘→700W 3:34)과 데이터 무결성(20종·분류 5/6/5/4·안전온도 허용값·에어프라이어/오븐 온도 범위) 모두 통과.

## 수익화·분석·검색·PWA

- **GA4** `G-DNGVSZ3SN9` (전 페이지 `<head>` 상단). 이벤트: `af_calculate`, `af_dir`, `af_unit_switch`, `af_example`, `mw_calculate`, `mw_preset`, `send_to_timer`, `copy_result`, `guide_search`, `guide_filter`, `guide_timer`, `guide_mw`, `timer_add`, `timer_start`, `timer_pause`, `timer_reset`, `timer_remove`, `timer_alert`, `tab_switch`, `lang_switch`, `theme_switch`, `affiliate_click`, `gumroad_click`.
- **알리익스프레스 어필리에이트 트래킹 ID `utility-kitchen-timer-gear`** (포털 > Manage tracking IDs > Create tracking ID, 총 22개). Link Generator에서 **Ship to: Korea + United States**로 배송 제한 경고 없이 생성, 각 링크를 `curl -sI`로 **302 → items.aliexpress.com item + `aff_fsk`** 확인. `rel="sponsored nofollow noopener"` + EN/KR 고지문.
  1. 백라이트 디지털 즉석 식품 탐침 온도계 — item 3256809620506640 — https://s.click.aliexpress.com/e/_c31TO9r6 (라이브 클릭 → `ko.aliexpress.com/item/1005009806821392.html?...aff_fsk=_c31TO9r6&aff_platform=portals-tool`)
  2. 2개 세트 재사용 에어프라이어 실리콘 라이너·머핀틀 — 3256811467570742 — https://s.click.aliexpress.com/e/_c4awTati
  3. 스테인리스 오븐 온도계(50~300°C, 스탠드·걸이) — 3256809512135422 — https://s.click.aliexpress.com/e/_c4rMoDuy
  4. 큰 LCD 자석형 디지털 주방 타이머 — 3256813183756290 — https://s.click.aliexpress.com/e/_c44DxEBO
  5. 2-in-1 유리 올리브오일 스프레이·디스펜서 병(16oz) — 3256813698899382 — https://s.click.aliexpress.com/e/_c4PL8ANa
- **Google Search Console** (`come0100@gmail.com`): 속성 `https://come0100-jpg.github.io/air-fryer-oven-lab/` 추가 → **소유권 자동 확인**(HTML 태그·Google 애널리틱스) → `sitemap.xml` 제출(첫 수집 “가져올 수 없음” 0페이지, 기존 사이트와 같은 패턴) → 홈 URL **색인 생성 요청 완료**(“우선순위 크롤링 대기열에 추가되었습니다”). 증빙 `evidence/search-console-*.png`.
- **상호 링크**: 16호 푸터에 Gumroad 스토어(대표 상품 5종+전체 보기), 영문 블로그·네이버 블로그, YouTube `@EverydaySmartLivingKorea`, 기존 유틸리티 15곳 링크. **기존 15곳 푸터에 16호 링크 추가·재배포 완료**(라이브 HTML에서 `air-fryer-oven-lab/` 확인):
  `everyday-smart-tools` `946286f` · `creator-text-tools` `c7f1d66` · `quick-file-converter` `a9c4bd5` · `marathon-pace-lab` `d9ddf05` · `qr-share-kit` `b267ac1` · `global-size-unit-converter` `ce782b1` · `runlog-shoe-mileage` `f618cb7` · `global-trip-cost-planner` `ab43ce7` · `kr-benefit-calculator` `fad138e` · `pay-loan-lab` `a6d4cff` · `calorie-fasting-lab` `45c9538` · `subscription-audit-lab` `b113ce1` · `timezone-business-day-lab` `b5e599e` · `fuel-ev-commute-lab` `1d3aceb` · `rent-vs-buy-lab` `fac3197`
- **PWA**: `manifest.webmanifest`, `sw.js`(`afm-v4`, same-origin network-first + 오프라인 캐시), `icon-192.png`/`icon-512.png`(PIL로 직접 생성: 주황 그라데이션 에어프라이어+김 아이콘). `privacy.html`·`terms.html`·`contact.html`(KR/EN), `robots.txt`, `sitemap.xml`, `.nojekyll`.

## 버그 수정 기록

- `33843c3`: `readAf()`가 `time`만 넘기고 `computeAirfryer()`는 `timeMin`을 읽어 초기 결과가 “—”로 비어 있던 버그 수정(라이브에서 발견, `?v=20261229b`, `afm-v2`).
- `b14030c`: 한국어 분 표기 공백(“25 분”→“25분”), 타이머 빠른 선택 버튼 라벨 번역, 전자레인지 에너지에 J 단위 표시(`?v=20261229c`, `afm-v3`).
- `95f41fd`: 알리 제휴 5종 연결(`?v=20261229d`, `afm-v4`).

## 커밋

`7b93835` 최초 배포(`afm-v1`) → `33843c3` timeMin 수정(`afm-v2`) → `b14030c` 문구·단위 다듬기(`afm-v3`) → `95f41fd` 제휴 5종 연결(`afm-v4`) → `27365b1`/`463a774` 임시 390px 프리뷰 → `27baad7` 프리뷰 제거 → 문서·증빙 커밋

## 증빙 (`evidence/`)

- 스크린샷: `desktop-airfryer-ko.png`, `desktop-airfryer-ko-breakdown.png`, `desktop-airfryer-en.png`, `dark-airfryer-en.png`, `desktop-microwave-ko.png`, `desktop-cheatsheet-ko.png`, `desktop-timer-ko.png`, `desktop-timer-half-alert-ko.png`, `mobile-390-tabs-ko.png`, `mobile-390-results-ko.png`, `search-console-verified.png`, `search-console-sitemap.png`, `search-console-index-requested.png`
- `verification-results.json` (197/197), `live-compare-inputs.json` (라이브 대조 32/32)
- 임시 390px 프리뷰 페이지(`_preview390*.html`)는 증빙 캡처 후 제거
