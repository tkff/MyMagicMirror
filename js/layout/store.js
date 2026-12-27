const fs = require("node:fs");
const path = require("node:path");
const Log = require("logger");
const { migrateLayoutBackgrounds, defaultBackground } = require("./background");
const { annotateCatalogPlugins } = require("./catalog-honesty");

const DATA_ROOT = () => path.join(global.root_path, "data");
const LIVE_LAYOUT_PATH = () => path.join(DATA_ROOT(), "layouts", "active.json");
const LAYOUT_SAMPLE_PATH = () => path.join(DATA_ROOT(), "layouts", "active.json.sample");
const TEMPLATES_DIR = () => path.join(DATA_ROOT(), "templates");

/**
 * Absolute path of the layout document the layout manager reads and writes.
 * Operators use `data/layouts/active.json`. Tests may set `MM_LAYOUT_FILE`.
 * @returns {string} Layout file path.
 */
function LAYOUT_PATH () {
	const override = process.env.MM_LAYOUT_FILE;
	if (typeof override === "string" && override.trim() !== "") {
		return path.resolve(override);
	}
	return LIVE_LAYOUT_PATH();
}

const CATALOG_PATH = () => path.join(global.root_path, "modules", "plugin-catalog.json");
const WALLPAPER_MODULE_NAMES = new Set(["Wallpaper", "wallpaper"]);

/**
 * Ensure layout data dirs exist and seed active.json from sample if missing.
 */
function ensureLayoutFiles () {
	const layoutsDir = path.dirname(LAYOUT_PATH());
	const templatesDir = TEMPLATES_DIR();
	fs.mkdirSync(layoutsDir, { recursive: true });
	fs.mkdirSync(templatesDir, { recursive: true });

	if (!fs.existsSync(LAYOUT_PATH())) {
		if (fs.existsSync(LAYOUT_SAMPLE_PATH())) {
			fs.copyFileSync(LAYOUT_SAMPLE_PATH(), LAYOUT_PATH());
			Log.log("Layout: seeded active.json from sample.");
		} else {
			const empty = {
				version: 1,
				activeScreenId: "home",
				screens: [
					{
						id: "home",
						name: "Home",
						templateId: "classic-mirror",
						schedule: null,
						background: defaultBackground(),
						blocks: []
					}
				],
				loops: []
			};
			fs.writeFileSync(LAYOUT_PATH(), `${JSON.stringify(empty, null, "\t")}\n`, "utf8");
			Log.log("Layout: created empty active.json.");
		}
	}
}

/**
 * @returns {object}
 */
function loadLayout () {
	ensureLayoutFiles();
	const raw = fs.readFileSync(LAYOUT_PATH(), "utf8");
	const layout = JSON.parse(raw);
	migrateLayoutBackgrounds(layout);
	return layout;
}

/**
 * @param {object} layout
 */
function saveLayout (layout) {
	ensureLayoutFiles();
	if (!layout || typeof layout !== "object") {
		throw new Error("Invalid layout document");
	}

	let previous = null;
	try {
		if (fs.existsSync(LAYOUT_PATH())) {
			previous = JSON.parse(fs.readFileSync(LAYOUT_PATH(), "utf8"));
		}
	} catch (err) {
		Log.debug?.(`Layout: could not read previous layout for secret merge: ${err.message}`);
	}
	let layoutToSave = layout;
	if (previous) {
		const { mergeLayoutSecrets } = require("./merge-secrets");
		layoutToSave = mergeLayoutSecrets(previous, layout);
	}
	if (!Array.isArray(layout.screens)) {
		throw new Error("Layout must include screens[]");
	}
	layout.version = layout.version || 1;
	if (!Array.isArray(layout.loops)) layout.loops = [];

	migrateLayoutBackgrounds(layout);

	for (const screen of layout.screens) {
		if (!screen || typeof screen !== "object") continue;
		if (screen.orientation !== "landscape" && screen.orientation !== "portrait") {
			screen.orientation = "portrait";
		}
	}

	const tmp = `${LAYOUT_PATH()}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(layoutToSave, null, "\t")}\n`, "utf8");
	fs.renameSync(tmp, LAYOUT_PATH());
	return layoutToSave;
}

/**
 * @returns {object[]}
 */
function listTemplates () {
	ensureLayoutFiles();
	const files = fs.readdirSync(TEMPLATES_DIR()).filter((f) => f.endsWith(".json"));
	return files.map((file) => {
		const data = JSON.parse(fs.readFileSync(path.join(TEMPLATES_DIR(), file), "utf8"));
		return data;
	});
}

/**
 * @param {string} templateId
 * @returns {object|null}
 */
function getTemplate (templateId) {
	return listTemplates().find((t) => t.id === templateId) || null;
}

const MODULE_SKIP_DIRS = new Set(["node_modules", ".git", ".previews"]);

/**
 * Title-case a folder/module id for admin display.
 * @param {string} value Raw folder or module name.
 * @returns {string} Display name.
 */
function titleizeModuleName (value) {
	return value
		.replace(/^MMM-/i, "")
		.replace(/[-_]+/g, " ")
		.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Resolve the MagicMirror module path for a directory under modules/.
 * Prefers `<dir>/<dir>.js`, then nested `MMM-*.js` (e.g. Hsl-stops/MMM-Hsl-stops).
 * @param {string} dirName Directory name under modules/.
 * @returns {string|null} Module path relative to modules/, or null if not loadable.
 */
function resolveLoadableModulePath (dirName) {
	const dir = path.join(global.root_path, "modules", dirName);
	const standard = path.join(dir, `${dirName}.js`);
	if (fs.existsSync(standard)) {
		return dirName;
	}

	let entries;
	try {
		entries = fs.readdirSync(dir);
	} catch {
		return null;
	}

	const mmm = entries.find((name) => (/^MMM-.*\.js$/i).test(name));
	if (mmm) {
		return `${dirName}/${mmm.replace(/\.js$/i, "")}`;
	}

	return null;
}

/**
 * Scan modules/ for loadable module folders not already in the static catalog.
 * @param {object[]} plugins Existing catalog plugins.
 * @returns {object[]} Discovered plugin entries.
 */
function discoverMissingPlugins (plugins) {
	const modulesRoot = path.join(global.root_path, "modules");
	const known = new Set();
	for (const plugin of plugins) {
		if (!plugin?.module) continue;
		known.add(plugin.module);
		known.add(plugin.module.split("/").pop());
	}
	// Wallpaper is a layout/core setting, not a placeable catalog module
	for (const name of WALLPAPER_MODULE_NAMES) known.add(name);

	let dirs;
	try {
		dirs = fs.readdirSync(modulesRoot, { withFileTypes: true });
	} catch (err) {
		Log.error("Catalog: failed to scan modules/", err);
		return [];
	}

	const discovered = [];
	for (const entry of dirs) {
		if (!entry.isDirectory() || MODULE_SKIP_DIRS.has(entry.name)) continue;
		const modulePath = resolveLoadableModulePath(entry.name);
		if (!modulePath) continue;

		const baseName = modulePath.split("/").pop();
		if (known.has(modulePath) || known.has(entry.name) || known.has(baseName)) {
			continue;
		}

		const id = entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
		discovered.push({
			id: id || baseName.toLowerCase(),
			name: titleizeModuleName(baseName),
			category: "Installed",
			module: modulePath,
			kind: "module",
			scope: "global",
			status: "ready",
			description: `Discovered under modules/${entry.name}`,
			configSchema: [],
			discovered: true
		});
		known.add(modulePath);
		known.add(entry.name);
		known.add(baseName);
	}

	discovered.sort((a, b) => a.name.localeCompare(b.name));
	return discovered;
}

/**
 * @returns {object}
 */
function loadCatalog () {
	const raw = fs.readFileSync(CATALOG_PATH(), "utf8");
	const catalog = JSON.parse(raw);
	const plugins = Array.isArray(catalog.plugins) ? catalog.plugins.slice() : [];
	const extras = discoverMissingPlugins(plugins);
	catalog.plugins = annotateCatalogPlugins(
		extras.length ? plugins.concat(extras) : plugins,
		(moduleName) => isCatalogModuleAvailable(moduleName)
	);
	try {
		const { enrichCatalog } = require("./admin-schema");
		return enrichCatalog(catalog);
	} catch (err) {
		Log.warn("Layout: admin schema enrich skipped:", err.message);
		return catalog;
	}
}

/**
 * Whether a catalog module path can be loaded from modules/.
 * @param {string} moduleName Catalog `module` field.
 * @returns {boolean}
 */
function isCatalogModuleAvailable (moduleName) {
	if (!moduleName || typeof moduleName !== "string") return false;
	if (WALLPAPER_MODULE_NAMES.has(moduleName)) {
		return Boolean(resolveLoadableModulePath("Wallpaper"));
	}

	const dirName = moduleName.split("/")[0];
	const resolved = resolveLoadableModulePath(dirName);
	if (!resolved) return false;
	if (moduleName === dirName || moduleName === resolved) return true;
	return fs.existsSync(path.join(global.root_path, "modules", `${moduleName}.js`));
}

/**
 * @param {string} pluginId
 * @returns {object|null}
 */
function getPlugin (pluginId) {
	const catalog = loadCatalog();
	return (catalog.plugins || []).find((p) => p.id === pluginId) || null;
}

module.exports = {
	ensureLayoutFiles,
	loadLayout,
	saveLayout,
	listTemplates,
	getTemplate,
	loadCatalog,
	getPlugin,
	isCatalogModuleAvailable,
	LAYOUT_PATH
};
