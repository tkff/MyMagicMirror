/**
 * Screen-level background (Wallpaper) settings — not a placeable module.
 */

const DEFAULT_FILTER = "grayscale(0.35) brightness(0.45)";

const BACKGROUND_ADMIN_FIELDS = [
	{
		key: "enabled",
		label: "Enable background",
		type: "boolean",
		default: false,
		help: "Shows a full-screen wallpaper behind modules on this screen."
	},
	{
		key: "source",
		label: "Image source",
		type: "string",
		default: "local:Wallpapers",
		placeholder: "local:Wallpapers",
		help: "local:Wallpapers, local:/abs/path, or an http(s) image URL.",
		showIf: { enabled: true }
	},
	{
		key: "opacity",
		label: "Opacity",
		type: "number",
		default: 1,
		min: 0,
		max: 1,
		step: 0.05,
		help: "0 = invisible, 1 = fully visible.",
		showIf: { enabled: true }
	},
	{
		key: "size",
		label: "Fit",
		type: "select",
		default: "cover",
		options: [
			{ value: "cover", label: "Cover" },
			{ value: "contain", label: "Contain" },
			{ value: "fill", label: "Fill" }
		],
		showIf: { enabled: true }
	},
	{
		key: "filter",
		label: "CSS filter",
		type: "string",
		default: DEFAULT_FILTER,
		help: "Dims/desaturates so overlays stay readable.",
		showIf: { enabled: true }
	},
	{
		key: "slideInterval",
		label: "Slide interval (ms)",
		type: "number",
		default: 300000,
		min: 0,
		step: 1000,
		help: "For folders with multiple images. 0 disables rotation.",
		showIf: { enabled: true }
	},
	{
		key: "crossfade",
		label: "Crossfade slides",
		type: "boolean",
		default: true,
		showIf: { enabled: true }
	},
	{
		key: "shuffle",
		label: "Shuffle",
		type: "boolean",
		default: true,
		showIf: { enabled: true }
	}
];

/**
 * @returns {object}
 */
function defaultBackground () {
	return {
		enabled: false,
		source: "local:Wallpapers",
		opacity: 1,
		size: "cover",
		filter: DEFAULT_FILTER,
		slideInterval: 300000,
		crossfade: true,
		shuffle: true
	};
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
	const opacity = Number(out.opacity);
	out.opacity = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
	const slide = Number(out.slideInterval);
	out.slideInterval = Number.isFinite(slide) && slide >= 0 ? slide : base.slideInterval;
	if (!out.source) out.source = base.source;
	if (!out.size) out.size = base.size;
	if (typeof out.filter !== "string") out.filter = base.filter;
	out.crossfade = out.crossfade !== false;
	out.shuffle = out.shuffle !== false;
	return out;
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
	if (typeof cfg.source === "string" && cfg.source) next.source = cfg.source;
	if (typeof cfg.size === "string" && cfg.size) next.size = cfg.size;
	if (typeof cfg.filter === "string") next.filter = cfg.filter;
	if (cfg.slideInterval !== undefined) {
		const slide = Number(cfg.slideInterval);
		if (Number.isFinite(slide) && slide >= 0) next.slideInterval = slide;
	}
	if (cfg.opacity !== undefined) {
		const opacity = Number(cfg.opacity);
		if (Number.isFinite(opacity)) next.opacity = Math.min(1, Math.max(0, opacity));
	}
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
 * Migrate wallpaper blocks on a screen into screen.background and strip them.
 * @param {object} screen
 * @returns {boolean} whether the screen changed
 */
function migrateScreenBackground (screen) {
	if (!screen || typeof screen !== "object") return false;
	let changed = false;
	const blocks = Array.isArray(screen.blocks) ? screen.blocks : [];
	const wallpaperBlocks = blocks.filter(isWallpaperBlock);

	if (!screen.background || typeof screen.background !== "object") {
		if (wallpaperBlocks.length) {
			screen.background = backgroundFromBlockConfig(wallpaperBlocks[0].config);
			changed = true;
		} else {
			screen.background = defaultBackground();
			changed = true;
		}
	} else {
		const before = JSON.stringify(screen.background);
		screen.background = normalizeBackground(screen.background);
		if (!screen.background.enabled && wallpaperBlocks.length) {
			screen.background = backgroundFromBlockConfig(wallpaperBlocks[0].config);
		}
		if (JSON.stringify(screen.background) !== before) changed = true;
	}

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
	DEFAULT_FILTER,
	BACKGROUND_ADMIN_FIELDS,
	defaultBackground,
	normalizeBackground,
	backgroundFromBlockConfig,
	isWallpaperBlock,
	migrateScreenBackground,
	migrateLayoutBackgrounds,
	wallpaperModuleFromBackground
};
