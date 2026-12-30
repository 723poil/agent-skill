skill ?= todo-map
export skill

.PHONY: list install uninstall validate versions release refresh-workspace
list install uninstall validate versions release refresh-workspace:
	@bash scripts/skill.sh "$@" "$$skill"
