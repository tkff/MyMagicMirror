const fs = require("node:fs");
const path = require("node:path");

const store = require("../../../js/layout/store");
const { compileLayout, blockToModule } = require("../../../js/layout/compiler");

const FIXTURE_DIR = path.join(__dirname, "../fixtures/layout-compiler");

/**
 * Load a JSON fixture from the layout-compiler fixture folder.
 * @param {string} name File name inside the fixture folder.
 * @returns {object} Parsed JSON.
 */
function readFixture (name) {
	return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8"));
}

/**
 * Deep-clone a JSON-serializable value so compile mutations stay local.
 * @param {object} value Fixture object.
 * @returns {object} Clone.
 */
function clone (value) {
	return JSON.parse(JSON.stringify(value));
}

const catalog = readFixture("catalog.json");
const template = readFixture("template.json");
const layouts = readFixture("layouts.json");

describe("layout compiler", () => {
	const originalGetTemplate = store.getTemplate;
	const originalLoadCatalog = store.loadCatalog;

	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	beforeEach(() => {
		store.getTemplate = (templateId) => (templateId === template.id ? clone(template) : null);
		store.loadCatalog = () => clone(catalog);
	});

	afterEach(() => {
		store.getTemplate = originalGetTemplate;
		store.loadCatalog = originalLoadCatalog;
	});

	/**
	 * Compile a named layout fixture.
	 * @param {string} layoutKey Key in layouts.json.
	 * @param {object} [options] compileLayout options.
	 * @returns {{ modules: object[], screen: object|null, layout: object }} Compiled result.
	 */
	function compileNamed (layoutKey, options) {
		return compileLayout(clone(layouts[layoutKey]), options);
	}

	it("maps template slots to MagicMirror positions", () => {
		const compiled = compileNamed("slotMapping", { applySchedules: false });
		const byModule = Object.fromEntries(compiled.modules.map((entry) => [entry.module, entry]));

		expect(byModule.clock.position).toBe("top_left");
		expect(byModule.calendar.position).toBe("top_right");
		expect(byModule.calendar.header).toBe("Calendar");
		expect(byModule.compliments.position).toBe("middle_center");
		expect(byModule.alert.position).toBeUndefined();
	});

	it("emits slot order as module order", () => {
		const compiled = compileNamed("slotOrder", { applySchedules: false });
		const left = compiled.modules.filter((entry) => entry.position === "top_left");

		expect(left.map((entry) => entry.module)).toEqual(["clock", "calendar", "compliments"]);
		expect(left.map((entry) => entry.order)).toEqual([0, 1, 2]);
		expect(compiled.modules.map((entry) => entry.module)).toEqual(["clock", "calendar", "compliments", "alert"]);
	});

	it("skips disabled blocks", () => {
		const compiled = compileNamed("disabledAndSchedule", { now: new Date("2026-12-06T12:00:00.000Z") });
		const modules = compiled.modules.map((entry) => entry.module);

		expect(modules).toContain("clock");
		expect(modules).not.toContain("calendar");
	});

	it("skips out-of-schedule blocks and keeps in-window blocks", () => {
		const night = compileNamed("disabledAndSchedule", { now: new Date("2026-12-06T23:30:00.000Z") });
		const day = compileNamed("disabledAndSchedule", { now: new Date("2026-12-06T12:00:00.000Z") });

		expect(night.modules.map((entry) => entry.module)).not.toContain("compliments");
		expect(day.modules.map((entry) => entry.module)).toContain("compliments");
	});

	it("inserts an enabled screen background as Wallpaper", () => {
		const compiled = compileNamed("enabledBackground", { applySchedules: false });
		const wallpaper = compiled.modules[0];

		expect(wallpaper).toEqual(expect.objectContaining({
			module: "Wallpaper",
			position: "fullscreen_below"
		}));
		expect(wallpaper.config.source).toBe("local:Wallpapers/unit-test.jpg");
		expect(wallpaper.config.orientation).toBe("horizontal");
		expect(wallpaper.config.opacity).toBeCloseTo(0.7, 5);
		expect(compiled.modules.map((entry) => entry.module)).toEqual(["Wallpaper", "clock"]);
	});

	it("skips leftover wallpaper blocks", () => {
		const compiled = compileNamed("leftoverWallpaper", { applySchedules: false });
		const wallpapers = compiled.modules.filter((entry) => entry.module === "Wallpaper");

		expect(wallpapers).toHaveLength(1);
		expect(wallpapers[0].config.source).toBe("local:Wallpapers/unit-test.jpg");
		expect(compiled.modules.some((entry) => entry.config?.source === "local:Wallpapers/leftover.jpg")).toBe(false);
		expect(blockToModule(
			{ id: "leftover-wallpaper", plugin: "wallpaper", config: { source: "local:Wallpapers/leftover.jpg" } },
			{ id: "wallpaper", module: "Wallpaper", status: "ready" },
			template
		)).toBeNull();
	});

	it("skips planned plugins", () => {
		const compiled = compileNamed("plannedPlugin", { applySchedules: false });

		expect(compiled.modules.map((entry) => entry.module)).toEqual(["clock"]);
		expect(compiled.modules.some((entry) => entry.module === "future-widget")).toBe(false);
		expect(blockToModule(
			{ id: "future", plugin: "future-widget", slot: "right_rail", config: {} },
			{ id: "future-widget", module: "future-widget", status: "planned" },
			template
		)).toBeNull();
	});
});
