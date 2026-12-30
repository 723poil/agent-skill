skill ?= todo-map
export skill

.PHONY: list install uninstall validate versions release sync-forma refresh-workspace
list install uninstall validate versions release sync-forma refresh-workspace:
	@bash scripts/skill.sh "$@" "$$skill"
