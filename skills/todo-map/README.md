# Todo 맵

할 일과 담당자, 기간을 한 장의 HTML 일정표로 만듭니다. 먼저 끝내야 하는 작업은 화살표로 연결합니다.

![소식지 발행 일정표에서 인터뷰, 원고 작성, 최종 교정이 화살표로 이어진 모습](../../docs/images/todo-map.png)

## 설치

저장소 루트에서 실행합니다. Node.js 18 이상이 필요합니다.

```sh
make install skill=todo-map
```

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

## 예제 실행

스킬을 설치하지 않아도 저장소 루트에서 예제 JSON을 HTML로 변환할 수 있습니다.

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

[전체 스킬](../../README.md) | [기본 예제](examples/todo-map.json) | [공동 작업 예제](examples/publishing.json) | [데이터 형식](SKILL.md#데이터-형식) | [변경 이력](CHANGELOG.md)
