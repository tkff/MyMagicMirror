const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "modules/plugin-catalog.json"), "utf8"));
const {
	isRecipe,
	isPlaceable,
	catalogBadges,
	catalogSubtitle,
	sortCatalogForAdmin,
	annotatePlugin,
	annotateCatalogPlugins
} = require("../../../js/layout/catalog-honesty");
const store = require("../../../js/layout/store");

const FIRST_PARTY_IDS = [
	"clock",
	"weather-current",
	"weather-forecast",
	"calendar-agenda",
	"news-rss",
	"compliments",
	"rain-map",
	"qrcode",
	"internet-monitor",
	"hsl-stops",
	"hsl-timetable"
];

const SHARED_RECIPE_MODULES = {
	calendar: "calendar-agenda",
	jsondata: "json-data",
	photourl: "photo-url"
};

describe("plugin catalog honesty", () => {
	const byId = Object.fromEntries(catalog.plugins.map((plugin) => [plugin.id, plugin]));

	it("gives every row a kind of module or recipe", () => {
		const bad = catalog.plugins.filter((plugin) => plugin.kind !== "module" && plugin.kind !== "recipe");
		expect(bad.map((plugin) => plugin.id)).toEqual([]);
	});

	it("keeps first-party modules as real modules, not recipes", () => {
		for (const id of FIRST_PARTY_IDS) {
			expect(byId[id]).toEqual(expect.objectContaining({
				kind: "module",
				status: "ready"
			}));
			expect(byId[id].recipeOf).toBeUndefined();
		}
	});

	it("labels shared-module shortcuts as recipes of those modules", () => {
		for (const [moduleName, primaryId] of Object.entries(SHARED_RECIPE_MODULES)) {
			expect(byId[primaryId]).toEqual(expect.objectContaining({
				kind: "module",
				module: moduleName
			}));
			const extras = catalog.plugins.filter((plugin) => plugin.module === moduleName && plugin.id !== primaryId);
			expect(extras.length).toBeGreaterThan(0);
			for (const plugin of extras) {
				expect(plugin.kind).toBe("recipe");
				expect(plugin.recipeOf).toBe(moduleName);
				expect(plugin.status).toBe("ready");
			}
		}
	});

	it("requires every recipe to name the shared module it configures", () => {
		const problems = catalog.plugins
			.filter((plugin) => plugin.kind === "recipe")
			.filter((plugin) => plugin.recipeOf !== plugin.module)
			.map((plugin) => plugin.id);
		expect(problems).toEqual([]);
	});

	it("marks HSL as first-class regional transit", () => {
		for (const id of ["hsl-stops", "hsl-timetable"]) {
			expect(byId[id]).toEqual(expect.objectContaining({
				kind: "module",
				scope: "regional",
				category: "Regional transit",
				status: "ready"
			}));
			expect(byId[id].description).toMatch(/Regional transit/);
		}
		const regional = catalog.plugins.filter((plugin) => plugin.scope === "regional").map((plugin) => plugin.id);
		expect(regional).toEqual(["hsl-stops", "hsl-timetable"]);
	});

	it("does not treat Wallpaper as a placeable catalog product", () => {
		expect(byId["weather-photos"]).toEqual(expect.objectContaining({
			kind: "recipe",
			recipeOf: "Wallpaper",
			placeable: false
		}));
	});
});

describe("catalog honesty helpers", () => {
	it("builds recipe and regional badges plus subtitles", () => {
		const recipe = catalog.plugins.find((plugin) => plugin.id === "google-calendar");
		expect(isRecipe(recipe)).toBe(true);
		expect(catalogBadges(recipe)).toEqual([{ className: "recipe", label: "recipe" }]);
		expect(catalogSubtitle(recipe)).toBe(recipe.description);
		expect(catalogSubtitle(recipe)).toMatch(/^Recipe of calendar/);
		expect(catalogSubtitle(recipe).match(/Recipe of calendar/g)).toHaveLength(1);
		expect(isPlaceable(recipe)).toBe(true);

		const hsl = catalog.plugins.find((plugin) => plugin.id === "hsl-stops");
		expect(catalogBadges(hsl)).toEqual([{ className: "regional", label: "regional transit" }]);
		expect(catalogSubtitle(hsl)).toMatch(/Regional transit/);
	});

	it("sorts modules ahead of recipes", () => {
		const sorted = sortCatalogForAdmin([
			{ id: "google-photos", kind: "recipe" },
			{ id: "clock", kind: "module" },
			{ id: "google-calendar", kind: "recipe" }
		]);
		expect(sorted.map((plugin) => plugin.id)).toEqual(["clock", "google-photos", "google-calendar"]);
	});

	it("marks missing modules unavailable and Wallpaper not placeable", () => {
		expect(annotatePlugin({ id: "calendar-monthly", module: "calendar_monthly", status: "ready" }, { moduleAvailable: false })).toEqual(
			expect.objectContaining({ kind: "module", status: "unavailable" })
		);
		expect(isPlaceable(annotatePlugin({
			id: "weather-photos",
			module: "Wallpaper",
			kind: "recipe",
			recipeOf: "Wallpaper",
			status: "ready"
		}))).toBe(false);
		expect(annotateCatalogPlugins(
			[{ id: "google-photos", module: "photourl", recipeOf: "photourl", status: "ready" }],
			() => true
		)[0].kind).toBe("recipe");
	});
});

describe("loaded catalog", () => {
	beforeAll(() => {
		global.root_path = ROOT;
	});

	it("keeps recipe labels after load and hides missing module folders", () => {
		const loaded = store.loadCatalog();
		const byId = Object.fromEntries(loaded.plugins.map((plugin) => [plugin.id, plugin]));

		expect(byId.clock.kind).toBe("module");
		expect(byId["google-calendar"]).toEqual(expect.objectContaining({
			kind: "recipe",
			recipeOf: "calendar",
			status: "ready"
		}));
		expect(byId["google-photos"].kind).toBe("recipe");
		expect(byId["dropbox-photos"].kind).toBe("recipe");
		expect(byId["hsl-stops"].scope).toBe("regional");
		expect(byId["weather-photos"].placeable).toBe(false);

		const monthlyAvailable = store.isCatalogModuleAvailable("calendar_monthly");
		expect(byId["calendar-monthly"].status).toBe(monthlyAvailable ? "ready" : "unavailable");
		expect(isPlaceable(byId["calendar-monthly"])).toBe(monthlyAvailable);
	});
});
