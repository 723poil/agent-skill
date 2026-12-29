# Agent Skills

Codex와 Claude Code에서 함께 쓰는 개인 에이전트 스킬 모음입니다. 스킬별로 설치하고 버전을 관리할 수 있습니다.

## Todo 맵

[**todo-map**](skills/todo-map/SKILL.md)은 할 일, 작업자, 날짜, 선행 관계를 데스크톱 브라우저에서 편집할 수 있는 HTML 한 장으로 만듭니다.

![소식지 발행 예시. 원고 작성 아래에 인용문 확인과 삽화 정리가 연결된 일정표](docs/images/todo-map.png)

- **차트에서 바로 편집** — 카드 가운데를 끌어 일정을 옮기고 양 끝을 끌어 기간을 조절합니다.
- **주 작업과 부 작업** — 같은 날짜의 독립 일정과 구분하고, 부 작업마다 작업자와 완료 여부를 지정합니다.
- **공동 작업** — 작업자를 여러 명 선택하고 사람별로 일정을 필터링합니다. 분야와 업무 도메인도 직접 정할 수 있습니다.
- **긴 일정표** — 날짜 행과 도메인 열이 고정됩니다. 오늘과 주말을 구분하고, 스크롤 밖의 일정까지 PNG로 내보낼 수 있습니다.

## 시작하기

Git, Bash, Make, Node.js 18 이상이 필요합니다. PNG 생성과 브라우저 테스트에는 Chrome 또는 Edge를 사용합니다.

```sh
gh repo clone 723poil/agent-skill
cd agent-skill
make install
make list
```

GitHub CLI가 없다면 저장소의 ZIP을 내려받아 압축을 풀고 해당 폴더에서 `make install`을 실행해도 됩니다. Git 이력과 태그를 확인하려면 저장소를 복제하세요.

`make list`에서 두 경로에 `linked`가 표시되면 설치가 끝났습니다. 새 세션에서 다음과 같이 요청해 보세요.

> 소식지 일정을 투두맵으로 만들어줘. 12월 29일까지 민지가 인터뷰를 진행하고, 31일에는 민지와 준호가 함께 원고를 작성해. 원고 작성의 부 작업으로 준호의 인용문 확인과 서연의 삽화 정리를 넣어줘.

설치 시 `~/.agents/skills/todo-map`과 `~/.claude/skills/todo-map`에 이 저장소를 가리키는 심볼릭 링크가 만들어집니다. **커밋 전의 수정도 두 에이전트에 반영됩니다.** `conflict`가 표시되면 기존 파일을 확인하고 백업한 후 다시 설치하세요. 저장소를 옮길 때는 먼저 `make uninstall`로 링크를 해제하세요.

## 예제 실행

스킬을 설치하지 않고도 저장소 루트에서 [공동 작업 예제](skills/todo-map/examples/publishing.json)를 실행할 수 있습니다.

```sh
node skills/todo-map/scripts/build.mjs skills/todo-map/examples/publishing.json \
  -o .build/publishing.html --png .build/publishing.png
```

생성된 `.build/publishing.html`을 브라우저로 엽니다. HTML만 필요하면 `--png .build/publishing.png`를 생략하세요. [기본 예제](skills/todo-map/examples/todo-map.json)와 [데이터 형식](skills/todo-map/SKILL.md#데이터-형식)도 참고하세요.

**개인 일정은 저장소 밖의 `~/todo-maps/`에 보관하세요.** 생성한 HTML에는 일정 데이터가 포함됩니다. 편집 내용은 현재 브라우저에 저장되며 원본 JSON은 그대로 유지됩니다. 다른 기기로 옮기거나 다시 생성할 때는 차트의 **파일로 저장**을 눌러 최신 JSON을 받으세요.

## 검증과 버전 관리

```sh
make validate
node --test skills/todo-map/tests/roadmap.test.mjs
make versions
```

`make validate`는 스킬 정의를 검사하고 기본 예제를 빌드합니다. 테스트는 JSON 유효성을 확인하고, 브라우저가 있으면 임시 프로필에서 차트 편집과 저장·복원을 검사합니다. 브라우저를 자동으로 찾지 못하면 `CHROME_PATH`에 실행 파일 경로를 지정하세요.

<details>
<summary>스킬별 태그 만들기와 이전 버전 복구</summary>

기본 스킬은 `todo-map`입니다. 다른 스킬은 명령에 `skill=폴더명`을 붙여 선택합니다.

각 스킬의 [CHANGELOG.md](skills/todo-map/CHANGELOG.md) 맨 위에 `## 1.1.1` 형식으로 새 버전과 변경 내용을 기록합니다. 버그 수정은 마지막 숫자, 호환되는 기능 추가는 가운데 숫자, 호환되지 않는 변경은 첫 숫자를 올립니다.

```sh
make validate
git add -- skills/todo-map
git diff --cached
git commit -m "fix(todo-map): 변경 내용 요약"
make release
make versions
```

`make release`는 예제를 다시 검증하고 현재 커밋에 `todo-map/v1.1.1` 형태의 로컬 태그를 만듭니다. 스킬에 커밋하지 않은 변경이 있거나 버전이 이전보다 높지 않으면 중단합니다. 원격 전송은 별도로 진행합니다.

```sh
git log --oneline -- skills/todo-map
git diff todo-map/v1.0.0 -- skills/todo-map
git show todo-map/v1.0.0:skills/todo-map/SKILL.md
```

이전 버전으로 복구하려면 먼저 현재 변경을 커밋하세요. 아래 명령은 변경 이력 파일을 제외하고 해당 스킬의 추적 파일을 이전 버전으로 덮어씁니다.

```sh
git restore --source=todo-map/v1.0.0 -- skills/todo-map ':(exclude)skills/todo-map/CHANGELOG.md'
make validate
git diff -- skills/todo-map
```

복구 내용을 새 버전으로 남길 때는 변경 이력에 새 번호와 이유를 추가한 뒤 위의 버전 기록 절차를 따르세요.

</details>

## 라이선스

[MIT License](LICENSE) · Copyright (c) 2026 723poil
