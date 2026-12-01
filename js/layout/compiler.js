const Log = require("logger");
const store = require("./store");
const { isBlockVisible, isScreenActive } = require("./schedule");
const {
	isWallpaperBlock,
	migrateLayoutBackgrounds,
	wallpaperModuleFromBackground
} = require("./background");
const { blocksInSlotOrder, slotOrderByBlockId } = require("./block-order");

/**
 * Resolve which screen should be active.
 * Prefers explicit activeScreenId when that screen is schedule-eligible;
 * otherwise first eligible screen; otherwise first screen.
 * @param {object} layout
 * @param {Date} [now]
 * @returns {object|null}
 */
function resolveActiveScreen (layout, now = new Date()) {
	if (!layout || !Array.isArray(layout.screens) || layout.screens.length === 0) {
		return null;
	}

	const byId = layout.screens.find((s) => s.id === layout.activeScreenId);
	if (byId && isScreenActive(byId, now)) {
		return byId;
	}

	const eligible = layout.screens.find((s) => isScreenActive(s, now));
	return eligible || layout.screens[0];
}

/**
 * Map screen orientation to Wallpaper module orientation values.
 * @param {string} [orientation]
 * @returns {"vertical"|"horizontal"|null}
 */
function wallpaperOrientationFromScreen (orientation) {
	if (orientation === "portrait") return "vertical";
	if (orientation === "landscape") return "horizontal";
	return null;
}

/**
 * Map a layout block to a MagicMirror module config entry.
 * @param {object} block
 * @param {object} plugin
 * @param {object|null} template
 * @returns {object|null}
 */
function blockToModule (block, plugin, template) {
	if (!plugin) {
		Log.warn(`Layout: unknown plugin "${block.plugin}" — skipping block ${block.id}`);
		return null;
	}
	if (plugin.status === "planned") {
		Log.warn(`Layout: plugin "${block.plugin}" is planned — skipping block ${block.id}`);
		return null;
	}

	// Wallpaper is a screen setting, not a placeable block
	if (isWallpaperBlock(block) || plugin.id === "wallpaper" || plugin.module === "Wallpaper") {
		Log.warn(`Layout: skipping placeable wallpaper block ${block.id} (use screen.background)`);
		return null;
	}

	const entry = {
		module: plugin.module,
		config: block.config && typeof block.config === "object" ? { ...block.config } : {}
	};

	if (block.header) entry.header = block.header;
	if (block.classes) entry.classes = block.classes;
	if (typeof block.order === "number" && Number.isFinite(block.order)) entry.order = block.order;
	if (block.disabled === true) entry.disabled = true;

	// Free-layout frame reserved for later; ignored by MM region renderer today
	if (block.frame) entry.frame = block.frame;

	if (block.slot) {
		const slot = template?.slots?.find((s) => s.id === block.slot);
		entry.position = slot?.mmPosition || block.slot;
	}

	return entry;
}

/**
 * Compile layout document into MagicMirror modules[].
 * @param {object} [layout]
 * @param {object} [options]
 * @param {Date} [options.now]
 * @param {boolean} [options.applySchedules]
 * @returns {{ modules: object[], screen: object|null, layout: object }}
 */
function compileLayout (layout, options = {}) {
	const doc = migrateLayoutBackgrounds(layout || store.loadLayout());
	const now = options.now || new Date();
	const applySchedules = options.applySchedules !== false;

	const screen = resolveActiveScreen(doc, now);
	if (!screen) {
		return { modules: [], screen: null, layout: doc };
	}

	const template = store.getTemplate(screen.templateId);
	const catalog = store.loadCatalog();
	const pluginsById = Object.fromEntries((catalog.plugins || []).map((p) => [p.id, p]));

	const modules = [];
	const backgroundModule = wallpaperModuleFromBackground(screen.background, screen.orientation);
	if (backgroundModule) modules.push(backgroundModule);

	const blocks = screen.blocks || [];
	const orderById = slotOrderByBlockId(blocks);

	// Emit each slot's blocks in display order so DOM order matches when CSS order ties.
	const seenSlots = new Set();
	const slotSequence = [];
	for (const block of blocks) {
		const key = block?.slot || "";
		if (seenSlots.has(key)) continue;
		seenSlots.add(key);
		slotSequence.push(block?.slot || null);
	}

	for (const slotId of slotSequence) {
		for (const block of blocksInSlotOrder(blocks, slotId)) {
			if (applySchedules && !isBlockVisible(block, now)) {
				continue;
			}
			const plugin = pluginsById[block.plugin];
			const entry = blockToModule(block, plugin, template);
			if (!entry) continue;
			const slotOrder = orderById.get(block.id);
			if (typeof slotOrder === "number") entry.order = slotOrder;
			modules.push(entry);
		}
	}

	return { modules, screen, layout: doc };
}

/**
 * Find the enabled loop, if any.
 * @param {object} layout
 * @returns {object|null}
 */
function getEnabledLoop (layout) {
	if (!layout || !Array.isArray(layout.loops)) return null;
	return layout.loops.find((loop) => loop && loop.enabled === true) || null;
}

module.exports = {
	compileLayout,
	resolveActiveScreen,
	blockToModule,
	getEnabledLoop,
	wallpaperOrientationFromScreen
};
