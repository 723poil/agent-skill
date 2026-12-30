# Agent Skills

Codex와 Claude Code에서 쓰는 개인 스킬 모음입니다.

| 스킬 | 용도 | 버전 | 설치 명령 |
| --- | --- | --- | --- |
| [todo-map](skills/todo-map/README.md) | 담당자별 일정과 작업 순서를 차트로 정리 | [v1.6.1](skills/todo-map/CHANGELOG.md) | `npx skills add 723poil/agent-skill --skill todo-map -g` |

## 설치

Git과 Node.js 22.20.0 이상이 설치되어 있으면 어느 폴더에서든 위 표의 명령을 실행할 수 있습니다. `-g`는 모든 프로젝트에서 쓸 수 있도록 스킬을 전역으로 설치합니다.

Codex와 Claude Code에 함께 설치하려면 두 에이전트를 지정하세요.

```sh
npx skills add 723poil/agent-skill --skill todo-map -g -a codex -a claude-code
```

## 개발용 설치

스킬을 수정하면서 바로 테스트하려면 저장소를 복제하고 `make install`로 로컬 소스를 두 에이전트에 연결하세요. Bash와 Make가 필요합니다.

```sh
git clone https://github.com/723poil/agent-skill.git
cd agent-skill
make install skill=todo-map
```

같은 스킬을 이미 전역 설치했다면 `make list skill=todo-map`으로 경로를 먼저 확인하세요. `make install`은 기존 설치를 덮어쓰지 않습니다.

[스킬 관리 방법](docs/maintenance.md) | [MIT 라이선스](LICENSE)
