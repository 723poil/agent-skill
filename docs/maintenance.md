# 스킬 관리

저장소 루트에서 실행합니다. `skill`에는 `skills/` 아래의 폴더 이름을 지정합니다.

```sh
skill=todo-map
```

| 명령 | 용도 |
| --- | --- |
| `make install skill="$skill"` | Codex와 Claude Code에 스킬 연결 |
| `make list skill="$skill"` | 설치 경로, 최근 태그, 태그 이후 변경 여부 확인 |
| `make uninstall skill="$skill"` | 설치할 때 만든 심볼릭 링크 제거 |
| `make validate skill="$skill"` | 스킬 정의 검사 |
| `make versions skill="$skill"` | 버전별 태그와 변경 요약 확인 |

설치 경로는 `~/.agents/skills/`와 `~/.claude/skills/`입니다. 두 경로가 같은 소스 폴더를 가리키므로 커밋 전 수정도 바로 반영됩니다. `make list`에서 `linked`는 연결 완료, `missing`은 미설치, `conflict`는 같은 이름의 파일이나 다른 링크가 있는 상태입니다.

## 스킬 추가

1. `skills/스킬명/`에 `SKILL.md`, `README.md`, `CHANGELOG.md`를 둡니다.
2. `SKILL.md`의 `name`을 폴더 이름과 맞추고 `description`에 언제 쓰는 스킬인지 적습니다.
3. 사용법과 예제는 스킬의 `README.md`에 적고 [전체 스킬 목록](../README.md)에 한 행을 추가합니다.
   스킬 이름은 `[스킬명](skills/스킬명/README.md)`, 버전은 `[v1.0.0](skills/스킬명/CHANGELOG.md)` 형식으로 연결합니다.

## 버전 기록

스킬의 `CHANGELOG.md` 맨 위에 `## 1.2.3` 형식으로 새 버전과 변경 내용을 적습니다. 버그 수정은 마지막 숫자, 호환되는 기능 추가는 가운데 숫자, 호환성이 깨지는 변경은 첫 숫자를 올립니다.

```sh
make validate skill="$skill"
git add -- "skills/$skill"
git diff --cached
git commit -m "fix($skill): 변경 내용 요약"
make release skill="$skill"
make versions skill="$skill"
```

`make release`는 변경 이력에서 새 버전을 읽어 메인 README의 해당 스킬 행만 갱신합니다. README만 별도로 커밋한 뒤 그 커밋에 `스킬명/v1.2.3` 형식의 로컬 태그를 만듭니다. 표에 이미 새 버전이 적혀 있으면 현재 커밋에 태그만 만듭니다.

해당 스킬이나 메인 README에 커밋하지 않은 변경이 있거나 버전이 이전보다 높지 않으면 중단합니다. 커밋과 태그는 원격 저장소에 별도로 푸시합니다.

## Todo 맵 배포 시 포르마 동기화

포르마에서 Todo 맵 문서를 열고 `forma current`로 확인한 `FORMA_PROJECT` 값을 이 저장소의 로컬 Git 설정에 한 번 등록합니다. 문서 ID와 경로는 저장소에 커밋하지 않습니다.

```sh
git config --local todo-map.formaProject "프로젝트ID"
```

이후 `make release skill=todo-map`은 아래 순서로 실행됩니다.

1. 등록한 문서에서 디자인 토큰과 글자 스타일, 아이콘 원본을 읽습니다. 글꼴과 자간, 행간은 디자인 시스템의 글자 견본에서 읽습니다.
2. 동기화한 결과를 검증하고 바뀐 경우에만 `tokens.json`, `icons.json`, `template.html`을 별도로 커밋합니다.
3. README 버전을 갱신하고 연결된 워크스페이스를 같은 소스로 빌드한 뒤 태그를 만듭니다.

포르마의 AI 도구 연결에서 문서 조회를 허용해야 합니다. 조회 실패, 조회 도중 문서 변경, 필수 토큰이나 아이콘 누락 시 태그를 만들지 않습니다. 연결하지 않은 저장소에서는 기존 파일로 배포합니다. 연결을 해제하려면 `git config --local --unset todo-map.formaProject`를 실행합니다.

배포 전에 변경 내용을 살펴보려면 `make sync-forma`를 실행합니다. 이 명령은 파일만 갱신합니다. 변경이 있으면 검토 후 커밋하고 배포하세요. `make validate`는 포르마에 연결하지 않고 저장소의 파일을 검사합니다.

## Todo 맵 배포 시 워크스페이스 갱신

이 저장소에서 한 번만 워크스페이스 경로를 설정합니다. 경로는 로컬 Git 설정에만 저장됩니다.

```sh
git config --local todo-map.workspace "/워크스페이스/절대경로"
make refresh-workspace
```

이후 `make release skill=todo-map`은 태그 생성 직전에 연결한 폴더에서 `make build`를 실행합니다. `TODO_SKILL`로 이번 릴리스의 스킬 디렉터리를 전달하므로 전역 설치본을 먼저 갱신할 필요가 없습니다. 별도의 `git push`나 다른 기기의 배포는 이 작업을 실행하지 않습니다.

빌드가 실패하면 태그를 만들지 않습니다. 원인을 해결하고 같은 릴리스 명령을 다시 실행합니다. 페이지 갱신만 필요하면 `make refresh-workspace`를 사용합니다. 연결을 해제하려면 `git config --local --unset todo-map.workspace`를 실행합니다.

## 이전 버전 복구

현재 변경을 먼저 커밋하고 복구할 태그와 차이를 확인합니다.

```sh
tag=todo-map/v1.0.0
git diff "$tag" -- "skills/$skill"
```

아래 명령은 변경 이력과 사용 설명서를 제외한 스킬 파일을 해당 태그의 내용으로 되돌립니다.

```sh
git restore --source="$tag" -- "skills/$skill" ":(exclude)skills/$skill/CHANGELOG.md" ":(exclude)skills/$skill/README.md"
make validate skill="$skill"
git diff -- "skills/$skill"
```

복구한 동작에 맞게 사용 설명서를 고치고 새 버전에 복구 이유를 기록합니다.
