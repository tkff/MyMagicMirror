/**
 * Catalog honesty helpers: real modules vs recipes of a shared module.
 * Used by the layout store (Node) and the admin Modules list (browser UMD).
 * @param root
 * @param factory
 */
(function (root, factory) {
	if (typeof module === "object" && module.exports) {
		module.exports = factory();
	} else {
		root.CatalogHonesty = factory();
	}
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
	const WALLPAPER_MODULE_NAMES = new Set(["Wallpaper", "wallpaper"]);

	/**
	 * @param {object} plugin Catalog plugin entry.
	 * @returns {boolean}
	 */
	function isRecipe (plugin) {
		return plugin?.kind === "recipe";
	}

	/**
	 * @param {object} plugin Catalog plugin entry.
	 * @returns {boolean}
	 */
	function isRegional (plugin) {
		return plugin?.scope === "regional";
	}

	/**
	 * Wallpaper is a screen setting. Planned / unavailable rows are not addable.
	 * @param {object} plugin Catalog plugin entry.
	 * @returns {boolean}
	 */
	function isPlaceable (plugin) {
		if (!plugin) return false;
		if (plugin.placeable === false) return false;
		if (plugin.id === "wallpaper" || WALLPAPER_MODULE_NAMES.has(plugin.module)) return false;
		if (plugin.status === "planned" || plugin.status === "unavailable") return false;
		return true;
	}

	/**
	 * Badges shown next to a catalog name in admin.
	 * @param {object} plugin Catalog plugin entry.
	 * @returns {{ className: string, label: string }[]}
	 */
	function catalogBadges (plugin) {
		const badges = [];
		if (!plugin) return badges;
		if (plugin.status === "planned") badges.push({ className: "planned", label: "planned" });
		if (plugin.status === "unavailable") badges.push({ className: "unavailable", label: "unavailable" });
		if (isRecipe(plugin)) badges.push({ className: "recipe", label: "recipe" });
		if (isRegional(plugin)) badges.push({ className: "regional", label: "regional transit" });
		return badges;
	}

	/**
	 * Secondary line under a catalog name.
	 * @param {object} plugin Catalog plugin entry.
	 * @returns {string}
	 */
	function catalogSubtitle (plugin) {
		if (!plugin) return "";
		if (isRecipe(plugin)) {
			const shared = plugin.recipeOf || plugin.module || "shared module";
			return plugin.description || `Recipe of ${shared}`;
		}
		if (isRegional(plugin)) {
			return plugin.description || "Regional transit";
		}
		return plugin.description || plugin.module || "";
	}

	/**
	 * Modules first, then recipes, keeping relative catalog order.
	 * @param {object[]} plugins
	 * @returns {object[]}
	 */
	function sortCatalogForAdmin (plugins) {
		return [...(plugins || [])].sort((a, b) => {
			const rank = (plugin) => (isRecipe(plugin) ? 1 : 0);
			return rank(a) - rank(b);
		});
	}

	/**
	 * Fill honesty defaults and mark missing modules unavailable.
	 * @param {object} plugin Catalog plugin entry.
	 * @param {object} [options]
	 * @param {boolean} [options.moduleAvailable]
	 * @returns {object}
	 */
	function annotatePlugin (plugin, options = {}) {
		const next = { ...plugin };
		if (next.kind !== "recipe" && next.kind !== "module") {
			next.kind = next.recipeOf ? "recipe" : "module";
		}
		if (next.kind === "recipe" && !next.recipeOf) {
			next.recipeOf = next.module;
		}
		if (next.scope !== "regional") {
			next.scope = next.scope || "global";
		}
		if (WALLPAPER_MODULE_NAMES.has(next.module) || next.id === "wallpaper") {
			next.placeable = false;
		}
		if (options.moduleAvailable === false && next.status !== "planned") {
			next.status = "unavailable";
		}
		return next;
	}

	/**
	 * @param {object[]} plugins
	 * @param {(moduleName: string) => boolean} isModuleAvailable
	 * @returns {object[]}
	 */
	function annotateCatalogPlugins (plugins, isModuleAvailable) {
		return (plugins || []).map((plugin) => annotatePlugin(plugin, {
			moduleAvailable: typeof isModuleAvailable === "function"
				? isModuleAvailable(plugin?.module)
				: true
		}));
	}

	return {
		isRecipe,
		isRegional,
		isPlaceable,
		catalogBadges,
		catalogSubtitle,
		sortCatalogForAdmin,
		annotatePlugin,
		annotateCatalogPlugins
	};
}));
