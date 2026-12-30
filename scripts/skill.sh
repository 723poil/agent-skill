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
    node "$src/scripts/sync-tokens.mjs" --check
    node "$src/scripts/build.mjs" "$src/examples/todo-map.json" -o .build/todo-map.html
  fi
}

design_files=(skills/todo-map/{tokens.json,icons.json,template.html})
sync_forma() {
  local project
  [[ "$name" == todo-map ]] || fail "todo-map에서만 사용할 수 있습니다."
  if project=$(git config --local --get todo-map.formaProject); then
    [[ -n "$project" ]] || fail "todo-map.formaProject에 프로젝트 ID를 지정하세요."
  else
    [[ $? == 1 && "$command" == release ]] && return 0
    fail "이 저장소의 todo-map.formaProject 설정을 확인하세요."
  fi
  [[ -z "$(git status --porcelain -- "${design_files[@]}")" ]] ||
    fail "토큰, 아이콘 또는 템플릿에 커밋하지 않은 변경이 있습니다."
  node "$src/scripts/sync-tokens.mjs" --forma-project "$project"
  forma_synced=true
}

# 설치된 사본은 릴리스 시점에 이전 버전일 수 있다.
refresh_workspace() {
  local workspace
  if workspace=$(git config --local --get todo-map.workspace); then
    [[ "$workspace" == /* && -f "$workspace/Makefile" ]] ||
      fail "todo-map.workspace에 워크스페이스 루트의 절대 경로를 지정하세요."
  else
    [[ $? == 1 && "$command" == release ]] && return 0
    fail "이 저장소의 todo-map.workspace 설정을 확인하세요."
  fi
  make -C "$workspace" build TODO_SKILL="$src" || fail "워크스페이스 갱신 실패"
  echo "Todo 맵 워크스페이스 갱신 완료"
}

# 태그가 가리키는 커밋에도 새 버전이 보이도록 목록을 먼저 갱신한다.
update_readme_version() (
  local version=$1 tmp
  [[ -f README.md && ! -L README.md ]] || fail "메인 README.md를 찾을 수 없습니다."
  [[ -z "$(git status --porcelain -- README.md)" ]] || fail "메인 README.md의 변경을 먼저 커밋하세요."
  tmp=$(mktemp)
  trap 'rm -f "$tmp"' EXIT
  awk -v skill="$name" -v version="$version" '
    BEGIN {
      FS = OFS = "|"
      link = "[" skill "](skills/" skill "/README.md)"
      loglink = "(skills/" skill "/CHANGELOG.md)"
    }
    function trim(s) { gsub(/^[[:space:]]+|[[:space:]]+$/, "", s); return s }
    /^[[:space:]]*\|/ {
      if (trim($2) == link) {
        rows++
        for (i = 3; i <= NF; i++) {
          cell = trim($i)
          if (sub(/^\[v[0-9]+\.[0-9]+\.[0-9]+\]/, "", cell) && cell == loglink) {
            sub(/\[v[0-9]+\.[0-9]+\.[0-9]+\]/, "[v" version "]", $i)
            links++
          }
        }
      }
    }
    { print }
    END { if (rows != 1 || links != 1) exit 1 }
  ' README.md > "$tmp" || fail "README.md에서 $name 행과 CHANGELOG.md 버전 링크를 각각 하나씩 확인하세요."
  if cmp -s README.md "$tmp"; then return; fi
  cat "$tmp" > README.md
  git commit --only -m "docs($name): README 버전을 v${version}으로 갱신" -- README.md ||
    fail "README.md 커밋에 실패해 태그를 만들지 않았습니다."
)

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
  sync-forma) sync_forma ;;
  refresh-workspace)
    [[ "$name" == todo-map ]] || fail "todo-map에서만 사용할 수 있습니다."
    refresh_workspace
    ;;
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
    forma_synced=false
    if [[ "$name" == todo-map ]]; then
      [[ -z "$(git status --porcelain -- README.md)" ]] || fail "메인 README.md의 변경을 먼저 커밋하세요."
      sync_forma
    fi
    validate
    if [[ "$forma_synced" == true ]] && ! git diff --quiet -- "${design_files[@]}"; then
      git commit --only -m "chore(todo-map): v${version} 포르마 토큰과 아이콘 동기화" -- "${design_files[@]}"
    fi
    update_readme_version "$version"
    if [[ "$name" == todo-map ]]; then refresh_workspace; fi
    git tag -a "$tag" -m "$notes" HEAD
    echo "$tag 기록 완료"
    ;;
  *) fail "지원하지 않는 명령: $command" ;;
esac
