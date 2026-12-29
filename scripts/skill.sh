#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "$*" >&2; exit 1; }
command=${1:?}
name=${2:?}
[[ "$name" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]] || fail "잘못된 스킬 이름: $name"
src="$(pwd -P)/skills/$name"
[[ -f "$src/SKILL.md" ]] || fail "스킬을 찾을 수 없습니다: $name"
links=("$HOME/.agents/skills/$name" "$HOME/.claude/skills/$name")

state() {
  if [[ -L "$1" && "$(readlink "$1")" == "$src" ]]; then
    echo linked
  elif [[ -e "$1" || -L "$1" ]]; then
    echo conflict
  else
    echo missing
  fi
}

validate() {
  grep -Fxq "name: $name" "$src/SKILL.md" || fail "SKILL.md의 name을 확인하세요."
  grep -Eq '^description: .+' "$src/SKILL.md" || fail "description이 필요합니다."
  if [[ "$name" == todo-map ]]; then
    node "$src/scripts/build.mjs" "$src/examples/todo-map.json" -o .build/todo-map.html
  fi
}

case "$command" in
  list)
    latest=$(git tag --merged HEAD --list "$name/v*" --sort=-version:refname | sed -n '1p')
    echo "최근 태그  ${latest:-없음}"
    if [[ -n "$latest" ]]; then
      if ! git diff --quiet "$latest" -- "skills/$name" || [[ -n "$(git status --porcelain -- "skills/$name")" ]]; then
        echo "최근 태그 이후 변경 사항이 있습니다."
      fi
    fi
    for link in "${links[@]}"; do printf '%-10s %s\n' "$(state "$link")" "$link"; done
    ;;
  install|uninstall)
    for link in "${links[@]}"; do
      [[ "$(state "$link")" != conflict ]] || fail "기존 파일 또는 다른 링크를 보존합니다: $link"
    done
    for link in "${links[@]}"; do
      case "$command:$(state "$link")" in
        install:missing) mkdir -p "$(dirname "$link")"; ln -s "$src" "$link" ;;
        uninstall:linked) unlink "$link" ;;
      esac
      printf '%-10s %s\n' "$(state "$link")" "$link"
    done
    ;;
  validate) validate ;;
  versions)
    git tag --list "$name/v*" --sort=-version:refname --format='%(refname:short)  %(subject)'
    ;;
  release)
    [[ -z "$(git status --porcelain -- "skills/$name")" ]] || fail "스킬 변경을 먼저 커밋하세요."
    log="skills/$name/CHANGELOG.md"
    git ls-files --error-unmatch "$log" >/dev/null || fail "$log 파일을 커밋하세요."
    version=$(awk '/^## / {print $2; exit}' "$log")
    [[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || fail "첫 버전 제목을 ## 1.0.0 형식으로 작성하세요."
    tag="$name/v$version"
    latest=$(git tag --list "$name/v*" --sort=-version:refname | sed -n '1p')
    if [[ -n "$latest" ]]; then
      highest=$(printf '%s\n' "$latest" "$tag" | sort -V | tail -1)
      [[ "$tag" != "$latest" && "$tag" == "$highest" ]] || fail "$latest 보다 높은 버전을 적어 주세요."
    fi
    notes=$(awk '/^## / {if (++n==2) exit; next} n==1 && (NF || started) {print; started=1}' "$log")
    [[ -n "$notes" ]] || fail "변경 내역을 적어 주세요."
    validate
    git tag -a "$tag" -m "$notes" HEAD
    echo "$tag 기록 완료"
    ;;
  *) fail "지원하지 않는 명령: $command" ;;
esac
