skill ?= todo-map
export skill

.PHONY: list install uninstall validate versions release sync-forma
list install uninstall validate versions release sync-forma:
	@bash scripts/skill.sh "$@" "$$skill"
