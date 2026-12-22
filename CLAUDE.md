# 가족 기록 (familylog) 규칙집

가족의 복약·식사·기저귀·체온·수면·증상·병원·키몸무게를 기록하는 웹앱.
참고한 앱: 베이비타임(터치 몇 번으로 기록, 공동양육자), 열나요(체온 그래프, 타임라인).

## 취지 (이 순서로 판단한다)
1. **기록이 간편** — 홈에서 타일 한 번, 저장 한 번. 입력 단계를 늘리는 기능은 넣지 않는다.
2. **UI가 예쁨** — 애플 HIG 기준. 넓은 면을 진한 색으로 칠하지 않는다. 종류 색은 아이콘과 작은 표시에만.
3. **알아보기 쉬움** — 마지막 기록과 "얼마 전"이 한눈에. 글은 해요체, 쉬운 낱말.
4. **쌓이면 분석** — `js/insights.js`가 기록에서 계산한 사실을 문장으로 보여 준다.

## 꼭 지킬 것
- **의료 판단 금지.** 약 용량·간격·진단 기준을 코드에 넣지 않는다. 용량과 간격은 사용자가 약 상자·처방전대로 등록한 값만 쓰고, 앱은 시간 계산만 한다. 분석 문장도 "기록에서 센 사실"만 말한다.
- **개인정보 최소.** 실명·생년월일·사진·병원 이름 입력란을 만들지 않는다. 별명만.
- **대상 기기는 아이폰·아이패드.** PC 화면은 만들지 않는다. 900px 이상은 아이패드 2단.
- 터치 영역 44px 이상, 글자 대비 4.5:1 이상, 라이트·다크 모두 확인. 앱 안에 다크 모드 스위치를 두지 않는다.
- 사용자가 쓴 글을 화면에 넣을 때는 반드시 `esc()`.
- 화면 문구에 Firebase, uid 같은 내부 용어를 쓰지 않는다.

## 구조
```
index.html            껍데기 (탭 막대, 시트, 알림 띠 자리)
css/tokens.css        색·모서리·글꼴 토큰 (색은 여기서만 정한다)
css/app.css           부품 스타일
js/config.js          Firebase 설정 (비어 있으면 체험 모드)
js/backend.js         저장소 어댑터: Firebase / localStorage(체험)
js/state.js           상태 S, 읽기 도우미, 쓰기 함수
js/types.js           기록 종류, 아이콘, 구성원 유형
js/insights.js        분석 문장 규칙
js/charts.js          SVG 그래프
js/demo.js            체험 모드 예시 기록
js/views/*.js         화면: onboarding, home, timeline, analysis, settings, sheet(입력), common
database.rules.json   Realtime Database 보안 규칙 (고치면 콘솔에도 다시 붙여 넣기)
```

## 상태 흐름
처음(가족 만들기 / 코드로 들어가기) → 불러오는 중 → 홈 ⇄ 기록 ⇄ 분석 ⇄ 설정.
기록 입력은 어느 화면에서든 아래에서 올라오는 시트 하나로 한다.

## 데이터 (Realtime Database)
```
families/{fid}/meta      { name, owner, secret, joinOpen, createdAt }
families/{fid}/members   { uid: { nick, code, joinedAt } }     ← 기기 단위(익명 로그인)
families/{fid}/people    { pid: { nick, emoji, kind, types{}, order } }
families/{fid}/meds      { mid: { name, dose, pid?, daily, gapH?, fever } }
families/{fid}/records   { rid: { pid, type, at, by, byNick, ...종류별 값 } }
```
- 가족 코드 = `fid-secret` (6자리+6자리). 코드는 **들어올 때 한 번** 쓰는 열쇠이고, 그 뒤에는 members 명단에 있는 기기만 읽고 쓴다.
- `joinOpen`이 false면 코드를 알아도 못 들어온다.
- records는 최근 365일만 불러온다(`backend.js`).

## 엣지케이스 (이미 처리한 것)
- 2분 안 같은 종류 기록 → 확인창 / 저장 직후 되돌리기 / 미래 시각 막기
- 자는 중 기록은 `end: 0`, 수면 타일을 누르면 '일어남' 입력부터
- 통신 끊김 → `familylog.outbox`에 두었다가 다시 열 때 보냄
- 내보내진 기기 → 권한 거절을 받으면 처음 화면으로

## 작업 방식
- 고치기 전에 가정을 말하고, 필요한 곳만 고친다. 완료라고 말하기 전에 아이폰 폭(393px)·아이패드 폭(1024px)·다크에서 실제로 열어 본다.
- 아직 안 한 것: 앱을 닫아도 울리는 해열제 알림(서버 필요), AI 요약.
