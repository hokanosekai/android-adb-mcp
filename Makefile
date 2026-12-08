PLUGIN_DIR ?= $(HOME)/.gemini/config/plugins/android-adb

.PHONY: build test typecheck install-plugin

build:
	bun run build

test:
	bun test

typecheck:
	bun run typecheck

install-plugin:
	rm -rf "$(PLUGIN_DIR)"
	mkdir -p "$(PLUGIN_DIR)"
	cp plugin.json mcp_config.json hooks.json README.md LICENSE "$(PLUGIN_DIR)/"
	cp -R assets rules skills dist "$(PLUGIN_DIR)/"
