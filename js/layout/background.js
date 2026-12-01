/**
 * Screen-level background (Wallpaper) settings — not a placeable module.
 */

const BACKGROUND_ADMIN_FIELDS = require("./background-schema");

/**
 * @returns {object}
 */
function defaultBackground () {
	const out = {};
	for (const field of BACKGROUND_ADMIN_FIELDS) {
		if (Object.hasOwn(field, "default")) out[field.key] = field.default;
	}
	return out;
}

/**
 * Clamp opacity to 0–1; invalid → 1.
 * @param {unknown} value
 * @returns {number}
 */
function clampOpacity (value) {
	const opacity = Number(value);
	if (!Number.isFinite(opacity)) return 1;
	return Math.min(1, Math.max(0, opacity));
}

/**
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function nonNegNumber (value, fallback) {
	const num = Number(value);
	return Number.isFinite(num) && num >= 0 ? num : fallback;
}

/**
 * Normalize a screen.background object.
 * @param {object|null|undefined} raw
 * @returns {object}
 */
function normalizeBackground (raw) {
	const base = defaultBackground();
	if (!raw || typeof raw !== "object") return base;
	const out = { ...base, ...raw };
	out.enabled = raw.enabled === true;
	out.opacity = clampOpacity(out.opacity);
	out.slideInterval = nonNegNumber(out.slideInterval, base.slideInterval);
	if (!out.source) out.source = base.source;
	if (!out.size) out.size = base.size;
	if (typeof out.filter !== "string") out.filter = base.filter;
	out.crossfade = out.crossfade !== false;
	out.shuffle = out.shuffle !== false;
	return out;
}

/**
 * Copy optional string config keys onto background defaults.
 * @param {object} next
 * @param {object} cfg
 * @param {string[]} keys
 */
function assignNonEmptyStrings (next, cfg, keys) {
	for (const key of keys) {
		if (typeof cfg[key] === "string" && cfg[key]) next[key] = cfg[key];
	}
}

/**
 * Pull usable Wallpaper config keys from a legacy placeable block.
 * @param {object} config
 * @returns {object}
 */
function backgroundFromBlockConfig (config) {
	const cfg = config && typeof config === "object" ? config : {};
	const next = defaultBackground();
	next.enabled = true;
	assignNonEmptyStrings(next, cfg, ["source", "size"]);
	if (typeof cfg.filter === "string") next.filter = cfg.filter;
	if (cfg.slideInterval !== undefined) {
		next.slideInterval = nonNegNumber(cfg.slideInterval, next.slideInterval);
	}
	if (cfg.opacity !== undefined) next.opacity = clampOpacity(cfg.opacity);
	if (cfg.crossfade !== undefined) next.crossfade = cfg.crossfade !== false;
	if (cfg.shuffle !== undefined) next.shuffle = cfg.shuffle !== false;
	return next;
}

/**
 * True when a layout block is the legacy wallpaper module.
 * @param {object} block
 * @returns {boolean}
 */
function isWallpaperBlock (block) {
	return block?.plugin === "wallpaper" || block?.plugin === "Wallpaper";
}

/**
 * Ensure screen.background exists, preferring a legacy wallpaper block when needed.
 * @param {object} screen
 * @param {object[]} wallpaperBlocks
 * @returns {boolean}
 */
function ensureScreenBackground (screen, wallpaperBlocks) {
	if (!screen.background || typeof screen.background !== "object") {
		screen.background = wallpaperBlocks.length
			? backgroundFromBlockConfig(wallpaperBlocks[0].config)
			: defaultBackground();
		return true;
	}

	const before = JSON.stringify(screen.background);
	screen.background = normalizeBackground(screen.background);
	if (!screen.background.enabled && wallpaperBlocks.length) {
		screen.background = backgroundFromBlockConfig(wallpaperBlocks[0].config);
	}
	return JSON.stringify(screen.background) !== before;
}

/**
 * Migrate wallpaper blocks on a screen into screen.background and strip them.
 * @param {object} screen
 * @returns {boolean} whether the screen changed
 */
function migrateScreenBackground (screen) {
	if (!screen || typeof screen !== "object") return false;
	const blocks = Array.isArray(screen.blocks) ? screen.blocks : [];
	const wallpaperBlocks = blocks.filter(isWallpaperBlock);
	let changed = ensureScreenBackground(screen, wallpaperBlocks);

	if (wallpaperBlocks.length) {
		screen.blocks = blocks.filter((b) => !isWallpaperBlock(b));
		changed = true;
	}

	return changed;
}

/**
 * Migrate every screen in a layout document.
 * @param {object} layout
 * @returns {object}
 */
function migrateLayoutBackgrounds (layout) {
	if (!layout || typeof layout !== "object") return layout;
	if (!Array.isArray(layout.screens)) return layout;
	for (const screen of layout.screens) {
		migrateScreenBackground(screen);
	}
	return layout;
}

/**
 * Build Wallpaper module config from screen.background (+ orientation).
 * @param {object} background
 * @param {string} [screenOrientation]
 * @returns {object|null}
 */
function wallpaperModuleFromBackground (background, screenOrientation) {
	const bg = normalizeBackground(background);
	if (!bg.enabled) return null;

	const orientation = screenOrientation === "landscape" ? "horizontal" : "vertical";
	return {
		module: "Wallpaper",
		position: "fullscreen_below",
		config: {
			source: bg.source,
			size: bg.size,
			filter: bg.filter,
			opacity: bg.opacity,
			slideInterval: bg.slideInterval,
			crossfade: bg.crossfade,
			shuffle: bg.shuffle,
			orientation,
			fillRegion: true
		}
	};
}

module.exports = {
	BACKGROUND_ADMIN_FIELDS,
	defaultBackground,
	normalizeBackground,
	backgroundFromBlockConfig,
	isWallpaperBlock,
	migrateScreenBackground,
	migrateLayoutBackgrounds,
	wallpaperModuleFromBackground
};
