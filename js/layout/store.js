const fs = require("node:fs");
const path = require("node:path");
const Log = require("logger");

const DATA_ROOT = () => path.join(global.root_path, "data");
const LAYOUT_PATH = () => path.join(DATA_ROOT(), "layouts", "active.json");
const LAYOUT_SAMPLE_PATH = () => path.join(DATA_ROOT(), "layouts", "active.json.sample");
const TEMPLATES_DIR = () => path.join(DATA_ROOT(), "templates");
const CATALOG_PATH = () => path.join(global.root_path, "modules", "plugin-catalog.json");

/**
 * Ensure layout data dirs exist and seed active.json from sample if missing.
 */
function ensureLayoutFiles () {
	const layoutsDir = path.join(DATA_ROOT(), "layouts");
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
	return JSON.parse(raw);
}

/**
 * @param {object} layout
 */
function saveLayout (layout) {
	ensureLayoutFiles();
	if (!layout || typeof layout !== "object") {
		throw new Error("Invalid layout document");
	}
	if (!Array.isArray(layout.screens)) {
		throw new Error("Layout must include screens[]");
	}
	layout.version = layout.version || 1;
	if (!Array.isArray(layout.loops)) layout.loops = [];

	const tmp = `${LAYOUT_PATH()}.tmp`;
	fs.writeFileSync(tmp, `${JSON.stringify(layout, null, "\t")}\n`, "utf8");
	fs.renameSync(tmp, LAYOUT_PATH());
	return layout;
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

/**
 * @returns {object}
 */
function loadCatalog () {
	const raw = fs.readFileSync(CATALOG_PATH(), "utf8");
	return JSON.parse(raw);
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
	LAYOUT_PATH
};
