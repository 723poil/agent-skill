#!/usr/bin/env bash
# todo-map 스킬을 Codex와 Claude Code에 설치한다. 사용법: bash install.sh
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd -P)"
dest="$HOME/.agents/skills/todo-map"    # Codex가 읽는 위치
link="$HOME/.claude/skills/todo-map"    # Claude Code가 읽는 위치
backup="$HOME/.todo-map-backup-$(date +%Y%m%d-%H%M%S)"

mkdir -p "$HOME/.agents/skills" "$HOME/.claude/skills"
if [ -d "$dest" ] && [ "$(cd "$dest" && pwd -P)" = "$src" ]; then
  echo "이미 설치된 폴더에서 실행해 복사는 건너뛴다"
else
  # 이전에 설치한 것이 있으면 지우지 않고 옮겨 둔다
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    mkdir -p "$backup"; mv "$dest" "$backup/agents"; echo "이전 설치본: $backup"
  fi
  cp -R "$src" "$dest"
fi
if [ -e "$link" ] && [ ! -L "$link" ]; then
  mkdir -p "$backup"; mv "$link" "$backup/claude"; echo "이전 설치본: $backup"
fi
rm -f "$link"
ln -s "$dest" "$link"

echo "설치 완료"
echo "  Codex:       $dest"
echo "  Claude Code: $link"
command -v node >/dev/null || echo "안내: Node 18 이상을 설치해야 맵을 만들 수 있다"
echo "열려 있던 Codex와 Claude Code는 다시 시작한다"
