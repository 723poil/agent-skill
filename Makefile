skill ?= todo-map
export skill

.PHONY: list install uninstall validate versions release
list install uninstall validate versions release:
	@bash scripts/skill.sh "$@" "$$skill"
