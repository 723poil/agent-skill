# 개인 에이전트 스킬

직접 만든 스킬을 `skills/<이름>/`에서 관리한다. 현재 기본 스킬은 [todo-map](skills/todo-map/SKILL.md)이다. 할 일과 작업자, 일정, 선행 관계를 HTML 로드맵으로 만든다.

## 설치와 확인

Git, Bash, Make, Node.js 18 이상이 필요하다. 저장소 루트에서 실행한다.

```sh
make install
make list
make validate
```

`~/.agents/skills/todo-map`과 `~/.claude/skills/todo-map`이 모두 `linked`이면 설치가 끝난다. 두 링크는 현재 작업 폴더를 가리키므로 **커밋 전의 수정도 두 에이전트가 읽을 수 있다.** 이미 열린 세션에서는 새 세션을 시작해야 변경을 읽을 수 있다.

- `conflict`가 나오면 해당 경로를 확인하고 기존 파일이나 링크를 백업한 뒤 다시 설치한다.
- `make uninstall`은 이 원본을 직접 가리키는 링크만 해제한다. 저장소를 옮기기 전에 실행하고 옮긴 뒤 다시 설치한다.
- 다른 스킬은 명령에 `skill=폴더명`을 붙여 선택한다.

`make validate`는 스킬 이름과 설명을 확인하고 [예제](skills/todo-map/examples/todo-map.json)를 `.build/todo-map.html`로 만든다. Chrome 또는 Edge가 있으면 다음 명령으로 PNG와 배치도 확인할 수 있다.

```sh
node skills/todo-map/scripts/build.mjs skills/todo-map/examples/todo-map.json \
  -o .build/todo-map.html --png .build/todo-map.png
```

[공동 작업 예제](skills/todo-map/examples/publishing.json)로 주 작업과 부 작업을 편집해 볼 수 있다. 브라우저에서 바꾼 내용을 다시 생성할 때는 **파일로 저장**으로 내보낸 JSON을 사용한다.

```sh
node skills/todo-map/scripts/build.mjs skills/todo-map/examples/publishing.json -o .build/publishing.html
node --test skills/todo-map/tests/roadmap.test.mjs
```

테스트는 기존 JSON과 부 작업의 유효성을 검사한다. Chrome이나 Edge가 있으면 임시 프로필로 차트 편집과 저장·복원도 검사한다. 브라우저 경로를 자동으로 찾지 못하면 `CHROME_PATH`로 지정할 수 있다.

개인 일정 데이터와 결과물은 저장소 밖의 `~/todo-maps/`에 둔다.

## 버전 기록

각 스킬의 [CHANGELOG.md](skills/todo-map/CHANGELOG.md) 맨 위에 `## 1.0.1` 형식의 제목과 변경 사항을 추가한다. 버그 수정은 마지막 숫자, 호환되는 기능 추가는 가운데 숫자, 기존 사용법과 호환되지 않는 변경은 첫 숫자를 올린다.

```sh
make validate
git add -- skills/todo-map
git diff --cached
git commit -m "fix(todo-map): 변경 내용 요약"
make release
make versions
```

`make release`는 예제를 다시 검증하고 현재 커밋에 `todo-map/v1.0.1` 형태의 **로컬 Git 태그**를 만든다. 커밋하지 않은 스킬 변경이 있거나 버전이 이전보다 높지 않으면 중단한다. 원격으로 전송하지 않는다.

## 이전 버전 확인과 복구

```sh
git log --oneline -- skills/todo-map
git diff todo-map/v1.0.0 -- skills/todo-map
git show todo-map/v1.0.0:skills/todo-map/SKILL.md
```

이전 버전을 다시 사용하려면 먼저 현재 변경을 커밋한다. 아래 명령은 해당 스킬의 추적 파일을 덮어쓰며 두 에이전트의 원본도 바뀐다. 변경 이력 파일은 유지한다.

```sh
git restore --source=todo-map/v1.0.0 -- skills/todo-map ':(exclude)skills/todo-map/CHANGELOG.md'
make validate
git diff -- skills/todo-map
```

복구를 새 버전으로 남기려면 변경 이력에 새 번호와 이유를 추가하고 위의 버전 기록 절차를 따른다.
