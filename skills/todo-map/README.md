# Todo 맵

할 일과 담당자, 기간을 한 장의 HTML 일정표로 만듭니다. 먼저 끝내야 하는 작업은 화살표로 연결합니다.

![소식지 발행 일정표에서 인터뷰, 원고 작성, 최종 교정이 화살표로 이어진 모습](../../docs/images/todo-map.png)

## 설치

Git과 Node.js 22.20.0 이상이 설치되어 있으면 어느 폴더에서든 다음 명령으로 전역 설치할 수 있습니다.

```sh
npx skills add 723poil/agent-skill --skill todo-map -g
```

Codex와 Claude Code에 함께 설치하려면 명령 끝에 `-a codex -a claude-code`를 붙이세요. 스킬을 직접 수정할 때는 [개발용 설치](../../README.md#개발용-설치)를 따르세요.

설치 후 Codex나 Claude Code의 새 세션에서 이렇게 요청할 수 있습니다.

> 소식지 발행 일정을 투두맵으로 만들어줘. 민지가 12월 29일까지 인터뷰를 마치고, 31일에 민지와 준호가 원고를 쓸 거야. 원고 작성 아래에 준호의 인용문 확인과 서연의 삽화 정리를 부 작업으로 넣어줘.

## 일정 편집

| 할 일 | 방법 |
| --- | --- |
| 일정 추가 | 날짜 칸에 마우스를 올리고 `+`를 누릅니다. 이미 일정이 있으면 카드 아래의 **같은 날짜에 추가**를 선택합니다. |
| 기간 변경 | 주 작업이나 부 작업 카드의 양 끝을 끕니다. 카드 가운데를 끌면 일정 전체가 이동합니다. |
| 상세 수정 | 카드를 누르면 아래에 편집 행이 열립니다. 담당자, 분야, 메모, 선행 작업을 바꿀 수 있습니다. |
| 담당자별 조회 | 상단에서 이름을 선택합니다. 여러 명이 맡은 작업은 각 담당자의 일정에 표시됩니다. |

편집 내용은 현재 브라우저에 저장됩니다. 원본 JSON을 갱신하거나 다른 기기에서 이어서 작업하려면 **파일로 저장**을 눌러 최신 JSON을 받으세요. HTML에도 일정 내용이 들어가므로 개인 일정은 저장소 밖에 보관하세요.

## 기간을 골라 이미지 저장

1. 일정표 상단에서 **이미지 저장**을 누릅니다.
2. 차트의 날짜 행에서 원하는 기간을 드래그합니다. 양쪽 조절점을 끌어 범위를 바꿀 수 있습니다. 하루는 날짜를 한 번 눌러 고릅니다.
3. 기간과 일정 개수를 확인하고 **PNG 저장**을 누릅니다. **전체 기간**으로 범위를 초기화하고 **Esc**로 취소할 수 있습니다.

양 끝 날짜를 포함해 기간과 겹치는 일정을 한 장에 담습니다. 작업자 필터로 가려진 일정, 접힌 부 작업, 스크롤 밖에 있는 내용도 저장됩니다. 기간에 걸친 카드는 선택한 구간에 맞춰 그리며 카드에는 실제 일정을 표시합니다. 일정표가 아주 크면 이미지 해상도를 자동으로 낮춥니다.

## 예제 실행

스킬을 설치하지 않아도 Node.js 18 이상으로 저장소 루트에서 예제 JSON을 HTML로 변환할 수 있습니다.

```sh
node skills/todo-map/scripts/build.mjs skills/todo-map/examples/publishing.json -o .build/publishing.html
```

브라우저에서 `.build/publishing.html`을 엽니다. PNG도 필요하면 명령 끝에 `--png .build/publishing.png`를 붙이세요.

## 테스트

```sh
make validate skill=todo-map
node --test skills/todo-map/tests/roadmap.test.mjs
```

PNG 생성과 브라우저 테스트에는 Chrome 또는 Edge가 필요합니다. 브라우저를 찾지 못하면 `CHROME_PATH`에 실행 파일 경로를 지정하세요.

## 디자인 토큰과 아이콘 관리

포르마의 **디자인 시스템**에서 가져온 [tokens.json](tokens.json)에 색상, 치수, 간격, 글자 스타일을 모았습니다. 색상은 `value`와 `dark`로 나누며, 다른 토큰을 참조할 때는 `alias`를 사용합니다.

[icons.json](icons.json)은 앱 로고와 기능 아이콘의 프레임, 경로, 선 두께, 색상 토큰을 담습니다. [포르마를 연결한 저장소](../../docs/maintenance.md#todo-맵-배포-시-포르마-동기화)에서는 `make release skill=todo-map`이 토큰과 아이콘을 자동으로 가져옵니다. 동기화만 하려면 `make sync-forma`를 실행합니다.

아이콘만 수동으로 가져올 때는 해당 문서의 `forma components` 결과를 저장소 밖에 JSON으로 저장하고 아래 명령을 실행합니다. 전체 문서나 컴포넌트 조회 파일은 커밋하지 않습니다.

```sh
node skills/todo-map/scripts/sync-tokens.mjs --from-forma /경로/components.json
```

토큰이나 아이콘 파일을 직접 수정한 경우 저장소 루트에서 아래 명령을 실행합니다. 변경한 원본과 갱신된 템플릿을 함께 커밋합니다.

```sh
node skills/todo-map/scripts/sync-tokens.mjs
make validate skill=todo-map
```

분야 색상은 등록 순서대로 첫 여섯 개를 사용하며 일곱 번째부터 자동으로 생성합니다. 글꼴은 Inter를 우선하고 한글은 Pretendard와 시스템 글꼴을 차례로 사용합니다. 생성된 HTML은 외부 파일 없이 열립니다. 기존 일정표에 변경 사항을 적용하려면 최신 일정 JSON으로 다시 생성하세요.

[전체 스킬](../../README.md) | [기본 예제](examples/todo-map.json) | [공동 작업 예제](examples/publishing.json) | [데이터 형식](SKILL.md#데이터-형식) | [변경 이력](CHANGELOG.md)
