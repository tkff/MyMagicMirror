const Log = require("logger");
const { getPlugin, loadCatalog } = require("./store");
const { isStoredSecret } = require("./merge-secrets");

/**
 * Deep-clone JSON-compatible values without sharing references.
 * @template T
 * @param {T} value
 * @returns {T}
 */
function cloneJson (value) {
	return JSON.parse(JSON.stringify(value));
}

/**
 * Blank password fields in a config object according to admin schema fields.
 * Mutates `config` in place.
 * @param {object} config
 * @param {object[]} fields
 */
function redactConfigBySchema (config, fields) {
	if (!config || typeof config !== "object" || Array.isArray(config)) return;

	for (const field of fields || []) {
		if (!field?.key) continue;
		const key = String(field.key);

		if (field.type === "password") {
			if (isStoredSecret(config[key])) {
				Object.defineProperty(config, key, {
					value: "",
					enumerable: true,
					configurable: true,
					writable: true
				});
			}
			continue;
		}

		if (field.type === "object" && Array.isArray(field.fields)) {
			const child = config[key];
			if (child && typeof child === "object" && !Array.isArray(child)) {
				redactConfigBySchema(child, field.fields);
			}
			continue;
		}

		if (field.type === "list" && field.item?.type === "object" && Array.isArray(field.item.fields)) {
			if (!Array.isArray(config[key])) continue;
			for (const item of config[key]) {
				if (item && typeof item === "object" && !Array.isArray(item)) {
					redactConfigBySchema(item, field.item.fields);
				}
			}
		}
	}
}

/**
 * @param {string} pluginId
 * @returns {object[]|null}
 */
function schemaFieldsForPlugin (pluginId) {
	if (!pluginId) return null;
	try {
		const plugin = getPlugin(pluginId);
		const fields = plugin?.configSchema || plugin?.adminSchema;
		return Array.isArray(fields) ? fields : null;
	} catch (err) {
		Log.debug?.(`Layout secret redact skipped for ${pluginId}: ${err.message}`);
		return null;
	}
}

/**
 * @param {object} block
 */
function redactBlockSecrets (block) {
	if (!block || typeof block !== "object") return;
	const fields = schemaFieldsForPlugin(block.plugin);
	if (!fields || !block.config || typeof block.config !== "object") return;
	redactConfigBySchema(block.config, fields);
}

/**
 * Return a copy of the layout document with password fields blanked for clients.
 * Stored active.json is unchanged.
 * @param {object} layout
 * @returns {object}
 */
function redactLayoutSecrets (layout) {
	if (!layout || typeof layout !== "object") return layout;
	const copy = cloneJson(layout);
	for (const screen of copy.screens || []) {
		for (const block of screen.blocks || []) {
			redactBlockSecrets(block);
		}
	}
	return copy;
}

/**
 * Resolve a catalog plugin for a compiled MagicMirror module entry.
 * @param {string} moduleName
 * @returns {object|null}
 */
function findPluginForModule (moduleName) {
	if (!moduleName) return null;
	try {
		const catalog = loadCatalog();
		const plugins = catalog.plugins || [];
		return plugins.find((p) => p.module === moduleName || p.id === moduleName) || null;
	} catch (err) {
		Log.debug?.(`Layout secret redact: catalog lookup failed: ${err.message}`);
		return null;
	}
}

/**
 * Blank password fields on compiled MagicMirror module configs.
 * @param {object[]} modules
 * @returns {object[]}
 */
function redactCompiledModules (modules) {
	if (!Array.isArray(modules)) return modules;
	return modules.map((entry) => {
		if (!entry || typeof entry !== "object") return entry;
		const copy = cloneJson(entry);
		const plugin = findPluginForModule(copy.module);
		const fields = plugin?.configSchema || plugin?.adminSchema;
		if (Array.isArray(fields) && copy.config && typeof copy.config === "object") {
			redactConfigBySchema(copy.config, fields);
		}
		return copy;
	});
}

/**
 * Redact secrets from a compileLayout() payload (modules, screen blocks, layout doc).
 * @param {object} compiled
 * @returns {object}
 */
function redactCompiledSecrets (compiled) {
	if (!compiled || typeof compiled !== "object") return compiled;
	return {
		...compiled,
		modules: redactCompiledModules(compiled.modules),
		screen: compiled.screen ? redactLayoutSecrets({ screens: [compiled.screen] }).screens[0] : compiled.screen,
		layout: compiled.layout ? redactLayoutSecrets(compiled.layout) : compiled.layout
	};
}

/**
 * Redact password fields inside a live runtime config.modules list.
 * @param {object} cfg
 * @returns {object}
 */
function redactLiveConfigSecrets (cfg) {
	if (!cfg || typeof cfg !== "object") return cfg;
	const copy = cloneJson(cfg);
	if (Array.isArray(copy.modules)) {
		copy.modules = redactCompiledModules(copy.modules);
	}
	return copy;
}

module.exports = {
	redactLayoutSecrets,
	redactCompiledSecrets,
	redactCompiledModules,
	redactLiveConfigSecrets,
	redactConfigBySchema,
	cloneJson
};
