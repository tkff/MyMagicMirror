const path = require("node:path");

const {
	BACKGROUND_ADMIN_FIELDS,
	defaultBackground,
	normalizeBackground,
	backgroundFromBlockConfig,
	migrateScreenBackground,
	migrateLayoutBackgrounds,
	wallpaperModuleFromBackground,
	isWallpaperBlock
} = require("../../../js/layout/background");
const { compileLayout, blockToModule } = require("../../../js/layout/compiler");

describe("layout background", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	it("exposes opacity as a range field in the admin schema", () => {
		const opacity = BACKGROUND_ADMIN_FIELDS.find((f) => f.key === "opacity");
		const source = BACKGROUND_ADMIN_FIELDS.find((f) => f.key === "source");
		expect(opacity?.type).toBe("range");
		expect(opacity?.min).toBe(0);
		expect(opacity?.max).toBe(1);
		expect(source?.type).toBe("imageSource");
		expect(source?.optionsUrl).toBe("/api/layout/background-images");
		expect(String(source?.help || "")).toMatch(/drop/i);
		expect(String(source?.help || "")).toMatch(/Custom path/i);
	});

	it("normalizes missing background to disabled defaults", () => {
		const bg = normalizeBackground(null);
		expect(bg.enabled).toBe(false);
		expect(bg.source).toBe("local:Wallpapers");
		expect(bg.opacity).toBe(1);
	});

	it("clamps opacity to 0–1", () => {
		expect(normalizeBackground({ enabled: true, opacity: 2 }).opacity).toBe(1);
		expect(normalizeBackground({ enabled: true, opacity: -0.5 }).opacity).toBe(0);
	});

	it("builds background from a legacy wallpaper block", () => {
		const bg = backgroundFromBlockConfig({
			source: "https://example.com/a.jpg",
			size: "contain",
			slideInterval: 120000,
			opacity: 0.4
		});
		expect(bg.enabled).toBe(true);
		expect(bg.source).toBe("https://example.com/a.jpg");
		expect(bg.size).toBe("contain");
		expect(bg.slideInterval).toBe(120000);
		expect(bg.opacity).toBeCloseTo(0.4, 5);
	});

	it("migrates wallpaper blocks off the screen into background", () => {
		const screen = {
			id: "home",
			orientation: "portrait",
			blocks: [
				{
					id: "home-wallpaper",
					plugin: "wallpaper",
					slot: "fullscreen_below",
					config: { source: "local:Wallpapers", size: "cover", slideInterval: 300000 }
				},
				{ id: "home-clock", plugin: "clock", slot: "top_left", config: {} }
			]
		};
		expect(migrateScreenBackground(screen)).toBe(true);
		expect(screen.background.enabled).toBe(true);
		expect(screen.background.source).toBe("local:Wallpapers");
		expect(screen.blocks.map((b) => b.plugin)).toEqual(["clock"]);
		expect(isWallpaperBlock({ plugin: "wallpaper" })).toBe(true);
	});

	it("injects Wallpaper module from screen.background", () => {
		const entry = wallpaperModuleFromBackground(
			{ enabled: true, source: "local:Wallpapers", opacity: 0.7, size: "cover" },
			"landscape"
		);
		expect(entry).toEqual(expect.objectContaining({
			module: "Wallpaper",
			position: "fullscreen_below"
		}));
		expect(entry.config.orientation).toBe("horizontal");
		expect(entry.config.opacity).toBeCloseTo(0.7, 5);
		expect(wallpaperModuleFromBackground({ enabled: false }, "portrait")).toBeNull();
	});

	it("skips placeable wallpaper blocks in blockToModule", () => {
		const entry = blockToModule(
			{ id: "x", plugin: "wallpaper", config: {} },
			{ id: "wallpaper", module: "Wallpaper", status: "ready" },
			null
		);
		expect(entry).toBeNull();
	});

	it("compileLayout puts background Wallpaper first and drops wallpaper blocks", () => {
		const layout = migrateLayoutBackgrounds({
			version: 1,
			activeScreenId: "home",
			screens: [
				{
					id: "home",
					templateId: "classic-mirror",
					orientation: "portrait",
					blocks: [
						{
							id: "home-wallpaper",
							plugin: "wallpaper",
							slot: "fullscreen_below",
							config: { source: "local:Wallpapers", size: "cover" }
						},
						{ id: "home-alert", plugin: "alert", slot: null, config: {} }
					]
				}
			],
			loops: []
		});

		// Stub catalog lookup via compile using migrated background only —
		// after migrate, wallpaper block is gone; inject from background.
		const screen = layout.screens[0];
		expect(screen.background.enabled).toBe(true);
		expect(screen.blocks.some(isWallpaperBlock)).toBe(false);

		const injected = wallpaperModuleFromBackground(screen.background, screen.orientation);
		expect(injected.module).toBe("Wallpaper");
		expect(injected.config.source).toBe("local:Wallpapers");

		// compileLayout needs catalog plugins; alert may be unknown in test env —
		// still should include background module when catalog lacks wallpaper.
		const compiled = compileLayout(layout, { applySchedules: false });
		expect(compiled.modules[0]).toEqual(expect.objectContaining({
			module: "Wallpaper",
			position: "fullscreen_below"
		}));
		expect(compiled.modules.some((m) => m.module === "Wallpaper")).toBe(true);
		expect(defaultBackground().enabled).toBe(false);
	});
});
