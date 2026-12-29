---
name: todo-map
description: Use when the user wants todos, tasks or a schedule with owners, dates and dependencies shown as one visual roadmap or Gantt-style page, or wants to change a map made this way. Todo 맵, 투두맵, 투두리스트, 투두 로드맵, 할 일 로드맵, 간트 차트, 작업자별 일정, 일정 시각화 요청에 쓴다.
---

# Todo 맵

여러 사람의 Todo를 날짜 위에 놓고 선으로 이어 보여주는 HTML 한 장을 만든다. JSON에 내용을 적으면 `scripts/build.mjs`가 검사하고 그려준다. 디자인은 `template.html`에 이미 정해져 있다.

아래 `<스킬>`은 이 SKILL.md가 있는 폴더다.

## 만드는 순서

1. 사용자의 말에서 Todo, 작업자, 마감, 분야, 앞뒤 관계를 뽑는다. "내일", "다음 주 화요일"은 오늘 날짜를 확인해 실제 날짜로 바꾼다.
2. `<스킬>/examples/todo-map.json`과 같은 형식으로 JSON을 쓴다. 사용자가 위치를 정하지 않았으면 `~/todo-maps/<id>.json`에 둔다. 쓸 수 없는 환경이면 현재 폴더에 둔다.
3. 만든다.
   ```bash
   node <스킬>/scripts/build.mjs ~/todo-maps/<id>.json --png ~/todo-maps/<id>.png
   ```
   HTML은 JSON 옆에 같은 이름으로 생긴다. `오류:`가 나오면 JSON을 고쳐 다시 만든다.
4. PNG를 직접 열어 본다. 넘친 글자와 겹친 카드가 0개인지, 연결이 사용자의 말과 맞는지 확인한다.
5. HTML 경로를 알려주고, 사용자가 말하지 않아 추측한 작업자, 분야, 연결, 시작일을 함께 밝힌다.

고칠 때는 JSON만 고치고 3번부터 다시 한다. JSON이 없고 HTML만 있으면 HTML 안의 `<script id="data">` 내용을 JSON 파일로 꺼내서 고친다. `id`는 그대로 둔다. 브라우저에 저장된 체크 표시가 `id`로 이어진다.

## 데이터 형식

| 위치 | 항목 | 필수 | 내용 |
|---|---|---|---|
| 맵 | `id` | O | 영문 소문자, 숫자, `-` |
| 맵 | `title` | O | 화면 제목 |
| 맵 | `from` | O | 달력이 시작하는 날. 보통 오늘 |
| 맵 | `fields` | O | 분야 이름 1~6개. 적은 순서대로 색이 정해진다 |
| 맵 | `groups` | O | `{ name, todos }` 목록. 위에서부터 그린다 |
| Todo | `id` | O | 연결에 쓰는 이름. 맵 안에서 겹치지 않게 |
| Todo | `title` | O | 할 일 |
| Todo | `by` | O | 작업자 이름 목록. 여러 명 가능 |
| Todo | `field` | O | 분야 목록. 두 개 이상이면 그라데이션으로 그린다 |
| Todo | `end` | O | 마감일 `YYYY-MM-DD` |
| Todo | `start` | | 사용자가 시작일을 말했을 때만. 하루짜리는 `end`와 같게 |
| Todo | `drawFrom` | | 카드가 그려지는 시작 위치만 바꾼다. 화면 글자는 "M/D까지" 그대로 |
| Todo | `after` | | 먼저 끝나야 하는 Todo의 `id` 목록 |
| Todo | `note` | | 조건이나 주의할 점 한 줄 |
| Todo | `done` | | 이미 끝났으면 `true` |

`start`가 없으면 앞 Todo의 마감 다음 날부터, 앞 Todo가 없으면 `from`부터 그린다.

## 내용을 옮기는 기준

- **제목은 사용자가 쓴 말 그대로** 쓴다. 서버 이름, 기능 이름도 바꾸거나 번역하지 않는다. 화면에는 "투두" 대신 "Todo"라고 쓴다.
- **구간(`groups`)은 기능이나 주제**로 나눈다. 예: 회원가입, 알림. 작업자는 카드 안에 이름표로 들어가고 위쪽 버튼으로 골라 본다.
- **한 문장에 쉼표가 있어 한 Todo인지 여러 개인지 헷갈리면** 만들기 전에 묻는다.
- **"이후에 할 수 있다" 같은 조건**은 `note`에 적는다. 배포처럼 따로 끝나는 일은 별도 Todo로 만들고 `after`로 잇는다.

## 알아둘 것

- 화면에서 누른 체크는 그 브라우저에만 남는다. 모두에게 완료로 보이게 하려면 JSON에 `done: true`를 넣고 다시 만든다.
- 날짜 칸 너비, 줄바꿈, 카드 배치, 다크 모드는 자동이다. 색이나 모양을 바꿔 달라는 요청은 `template.html`을 고쳐야 하고, 이후 만드는 모든 맵에 적용된다고 알린다.
- Node 18 이상이 필요하다. 없으면 `template.html`을 복사해 `<script id="data">` 안의 JSON만 바꾼다.
- PNG는 크롬이나 엣지가 있어야 나온다. 다른 위치에 있으면 `CHROME_PATH`로 알려준다. 없으면 HTML만 만들어지고, 화면을 확인하지 못했다고 보고한다.
